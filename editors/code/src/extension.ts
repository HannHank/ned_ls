// Copyright (c) 2025 Johann Hanke
// SPDX-License-Identifier: MIT OR Apache-2.0
//
// Originally based on tower-lsp-boilerplate
// (https://github.com/IWANABETHATGUY/tower-lsp-boilerplate), which derives
// from Microsoft's MIT-licensed lsp-sample.

import {
	workspace,
	EventEmitter,
	ExtensionContext,
	TextDocumentChangeEvent,
} from "vscode";

import * as os from 'os';
import * as path from 'path';
import * as fs from 'fs';
import * as vscode from 'vscode';
import { minimatch } from "minimatch";

import {
	Disposable,
	Executable,
	LanguageClient,
	LanguageClientOptions,
} from "vscode-languageclient/node";

let client: LanguageClient;

function getLogLevel(): string {
	return vscode.workspace.getConfiguration('ned').get<string>('logLevel', 'info');
}

const NED_LANG = "nedls-ned";
const INI_LANG = "nedls-ini";

// language files.associations assigns to this uri
function associatedLanguage(uri: vscode.Uri): string | undefined {
	const assoc = workspace.getConfiguration("files", uri).get<Record<string, string>>("associations") ?? {};
	let best: { pattern: string, lang: string } | undefined;
	for (const [pattern, lang] of Object.entries(assoc)) {
		const target = pattern.includes("/") ? uri.path : path.posix.basename(uri.path);
		// check pattern against the full path if it contains a slash, otherwise against the basename
		if (minimatch(target, pattern, { dot: true, nocase: true }) && (!best || pattern.length > best.pattern.length)) {
			best = { pattern, lang };
		}
	}
	// returns the language id that files.associations assigns to the given uri, or undefined if none
	return best?.lang;
}

// false if VS Code assigns this .ned/.ini file to another extension's language
function handledByNedLs(uri: vscode.Uri): boolean {
	const ours = uri.path.endsWith(".ned") ? NED_LANG : uri.path.endsWith(".ini") ? INI_LANG : undefined;
	if (!ours) {
		return true;
	}
	// open document → VS Code already resolved its language 
	const doc = workspace.textDocuments.find(d => d.uri.toString() === uri.toString());
	if (doc) {
		return doc.languageId === ours;
	}
	// not open → server publishes workspace-wide, so check the associations ourselves
	const lang = associatedLanguage(uri);
	return lang === undefined || lang === ours;
}

// official extension 
const OFFICIAL_EXT = "opensim.omnetpp-vscode";
const OFFICIAL_INI_LANG = "OMNeT++ INI";
// i changed the ids from >0.3.0 
const OLD_LANGS = new Map([["OMNeT++ NED", NED_LANG], ["OMNeT++ INI", INI_LANG]]);
const PROMPT_DISMISSED_KEY = "associationPromptDismissed";

let prompting = false;

// asks once which extension handles .ned/.ini files, otherwise VS Code picks one by registration order
async function checkAssociations(context: ExtensionContext): Promise<void> {
	if (prompting || context.globalState.get<boolean>(PROMPT_DISMISSED_KEY)) {
		return;
	}
	const files = workspace.getConfiguration("files");
	const assoc = files.get<Record<string, string>>("associations") ?? {};
	const configured = (ext: string) => Object.keys(assoc).some(pattern => pattern.toLowerCase().endsWith(ext));

	// console.log("files.associations", assoc, "configured .ned", configured(".ned"), "configured .ini", configured(".ini"));

	const officialInstalled = vscode.extensions.getExtension(OFFICIAL_EXT) !== undefined;
	const never = "Don't ask again";

	prompting = true;
	try {

		if (officialInstalled && !(configured(".ned") && configured(".ini"))) {
			const both = "ned_ls for both";
			const nedOnly = "ned_ls for NED, omnetpp-vscode for INI";
			const choice = await vscode.window.showInformationMessage(
				"The omnetpp-vscode extension handles .ned and .ini files too. Which extension should handle them?",
				both, nedOnly, never,
			);
			if (choice === both || choice === nedOnly) {
				// need to re-read the settings → might have changed 
				const fresh = workspace.getConfiguration("files");
				await fresh.update("associations", {
					...fresh.inspect<Record<string, string>>("associations")?.globalValue,
					"*.ned": NED_LANG,
					"*.ini": choice === both ? INI_LANG : OFFICIAL_INI_LANG,
				}, vscode.ConfigurationTarget.Global);

			} else if (choice === never) {
				await context.globalState.update(PROMPT_DISMISSED_KEY, true);
			}
		} else if (!officialInstalled && Object.values(assoc).some(lang => OLD_LANGS.has(lang))) {
			const update = "Update";
			const choice = await vscode.window.showWarningMessage(
				'files.associations still uses the old ned_ls language IDs "OMNeT++ NED" / "OMNeT++ INI", so ned_ls no longer handles those files. Update them to "nedls-ned" / "nedls-ini"?',
				update, never,
			);
			if (choice === update) {
				// rewrite every settings level that still has old ids 
				const fresh = workspace.getConfiguration("files");
				const info = fresh.inspect<Record<string, string>>("associations");
				
				const levels: [Record<string, string> | undefined, vscode.ConfigurationTarget][] = [
					[info?.globalValue, vscode.ConfigurationTarget.Global],
					[info?.workspaceValue, vscode.ConfigurationTarget.Workspace],
				];
				// console.log("files.associations", assoc, "levels", levels);
				for (const [value, target] of levels) {
					if (value && Object.values(value).some(lang => OLD_LANGS.has(lang))) {
						const migrated = Object.fromEntries(Object.entries(value).map(([pattern, lang]) => [pattern, OLD_LANGS.get(lang) ?? lang]));
						await fresh.update("associations", migrated, target);
					}
				}
			} else if (choice === never) {
				await context.globalState.update(PROMPT_DISMISSED_KEY, true);
			}
		}
	} finally {
		prompting = false;
	}
}

function createClient(command: string, traceOutputChannel: vscode.LogOutputChannel): LanguageClient {
	const run: Executable = {
		command,
		options: {
			env: {
				...process.env,
				// eslint-disable-next-line @typescript-eslint/naming-convention
				RUST_LOG: getLogLevel(),
			},
		},
	};
	const clientOptions: LanguageClientOptions = {
		documentSelector: [
			{ scheme: "file", language: NED_LANG },
			{ scheme: "file", language: INI_LANG },
		],
		middleware: {
			// drop diagnostics for files another extension handles (https://github.com/HannHank/ned_ls/issues/1)
			handleDiagnostics(uri, diagnostics, next) {
				// [] clears stale markers
				next(uri, handledByNedLs(uri) ? diagnostics : []);
			},
		},
		traceOutputChannel,
	};
	return new LanguageClient("ned_ls", "ned language server", { run, debug: run }, clientOptions);
}

export function getServerPath(context: vscode.ExtensionContext): string {

	// Check if user configured a custom path to the server binary
	const config = vscode.workspace.getConfiguration('ned');
	const customPath = config.get<string>('serverPath');

	// Check if the custom path is set and valid
	if (customPath && customPath.trim() !== '') {
		if (!fs.existsSync(customPath)) {
			vscode.window.showWarningMessage(`The custom server path '${customPath}' does not exist. Falling back to default behavior.`);
		} else {
			return customPath;
		}
	}

	// Platform-specific VSIX builds bundle exactly one binary for the target platform
	const binName = os.platform() === 'win32' ? 'ned_ls.exe' : 'ned_ls';
	const bundledPath = context.asAbsolutePath(path.join('bin', binName));

	if (fs.existsSync(bundledPath)) {
		return bundledPath;
	}

	// Simple fallback to just use the system PATH
	console.log(`No bundled binary found. Relying on system PATH for '${binName}'.`);

	return binName;
}

export async function activate(context: ExtensionContext) {

	const serverPath = getServerPath(context);

	const command = process.env.SERVER_PATH || serverPath;

	// execution permissions for macOS/ Linux
	if (path.isAbsolute(command)) {
		try {
			fs.chmodSync(command, 0o755);
		} catch (e) {
			console.warn(`Could not set execution permissions on the binary at ${command}`);
		}
	}

	const traceOutputChannel = vscode.window.createOutputChannel("Ned Language Server Trace", { log: true });

	// Create the language client and start the client.
	client = createClient(command, traceOutputChannel);
	// activateInlayHints(context);
	client.start();

	context.subscriptions.push(workspace.onDidChangeConfiguration(async e => {
		// files.associations decides which .ned/.ini files we handle
		if (e.affectsConfiguration('ned.logLevel') || e.affectsConfiguration('files.associations')) {
			// fresh client → picks up the new log level and republishes diagnostics through the filter (restart() keeps the old options)
			await client.dispose();
			client = createClient(command, traceOutputChannel);
			await client.start();
		}
	}));

	// at startup and whenever an extension gets installed or enabled 
	checkAssociations(context).catch(console.error);
	context.subscriptions.push(vscode.extensions.onDidChange(() => checkAssociations(context).catch(console.error)));
}

export function deactivate(): Thenable<void> | undefined {
	if (!client) {
		return undefined;
	}
	return client.stop();
}

export function activateInlayHints(ctx: ExtensionContext) {
	const maybeUpdater = {
		hintsProvider: null as Disposable | null,
		updateHintsEventEmitter: new EventEmitter<void>(),

		async onConfigChange() {
			this.dispose();

			const event = this.updateHintsEventEmitter.event;
		},

		onDidChangeTextDocument({ contentChanges, document }: TextDocumentChangeEvent) {
			// debugger
			// this.updateHintsEventEmitter.fire();
		},

		dispose() {
			this.hintsProvider?.dispose();
			this.hintsProvider = null;
			this.updateHintsEventEmitter.dispose();
		},
	};

	workspace.onDidChangeConfiguration(maybeUpdater.onConfigChange, maybeUpdater, ctx.subscriptions);
	workspace.onDidChangeTextDocument(maybeUpdater.onDidChangeTextDocument, maybeUpdater, ctx.subscriptions);

	maybeUpdater.onConfigChange().catch(console.error);
}
