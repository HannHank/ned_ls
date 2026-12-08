use std::fs;

use zed::settings::LspSettings;
use zed_extension_api::{self as zed, LanguageServerId, Result};

// name of the server binary
const SERVER_BINARY: &str = "ned_ls";

// key in zed settings.json that points to the binary and its arguments
const SERVER_ID: &str = "ned_ls";

const GITHUB_REPO: &str = "HannHank/ned_ls";

const DOWNLOAD_DIR_PREFIX: &str = "ned_ls-";

struct NedLsExtension {
    cached_binary_path: Option<String>,
}

impl NedLsExtension {
    /// Order: `lsp.ned_ls.binary.path` from the settings, `ned_ls` on path,
    /// server downloaded from GitHub release.
    fn server_binary(
        &mut self,
        language_server_id: &LanguageServerId,
        worktree: &zed::Worktree,
    ) -> Result<(String, Vec<String>)> {
        let settings = LspSettings::for_worktree(SERVER_ID, worktree)
            .ok()
            .and_then(|settings| settings.binary);

        let args = settings
            .as_ref()
            .and_then(|binary| binary.arguments.clone())
            .unwrap_or_default();

        if let Some(path) = settings.as_ref().and_then(|binary| binary.path.clone()) {
            return Ok((path, args));
        }

        if let Some(path) = worktree.which(SERVER_BINARY) {
            return Ok((path, args));
        }

        if let Some(path) = &self.cached_binary_path
            && is_file(path)
        {
            return Ok((path.clone(), args));
        }

        match self.download_server(language_server_id) {
            Ok(path) => {
                zed::set_language_server_installation_status(
                    language_server_id,
                    &zed::LanguageServerInstallationStatus::None,
                );
                self.cached_binary_path = Some(path.clone());
                Ok((path, args))
            }
            Err(err) => {
                let message = format!(
                    "Could not download `{SERVER_BINARY}`: {err}\n\n\
                     Install it with `cargo install --git https://github.com/{GITHUB_REPO}`, or point Zed at the binary by adding to your settings.json:\n\n\
                     {{\n  \"lsp\": {{\n    \"{SERVER_ID}\": {{\n      \"binary\": {{\n        \
                     \"path\": \"/absolute/path/to/{SERVER_BINARY}\"\n      }}\n    }}\n  }}\n}}"
                );
                zed::set_language_server_installation_status(
                    language_server_id,
                    &zed::LanguageServerInstallationStatus::Failed(message.clone()),
                );
                Err(message)
            }
        }
    }

    /// Downloads the server for this platform from the latest GitHub release,
    /// unless that version is already present. Returns the binary path.
    fn download_server(&self, language_server_id: &LanguageServerId) -> Result<String> {
        zed::set_language_server_installation_status(
            language_server_id,
            &zed::LanguageServerInstallationStatus::CheckingForUpdate,
        );

        let release = match zed::latest_github_release(
            GITHUB_REPO,
            zed::GithubReleaseOptions {
                require_assets: true,
                pre_release: false,
            },
        ) {
            Ok(release) => release,
            // offline or rate limited → use previously downloaded binary if there is one
            Err(err) => return previously_downloaded_binary().ok_or(err),
        };

        let (os, arch) = zed::current_platform();
        let target = match (os, arch) {
            (zed::Os::Linux, zed::Architecture::X8664) => "x86_64-unknown-linux-gnu",
            (zed::Os::Linux, zed::Architecture::Aarch64) => "aarch64-unknown-linux-gnu",
            (zed::Os::Mac, zed::Architecture::X8664) => "x86_64-apple-darwin",
            (zed::Os::Mac, zed::Architecture::Aarch64) => "aarch64-apple-darwin",
            (zed::Os::Windows, zed::Architecture::X8664) => "x86_64-pc-windows-msvc",
            _ => return Err("there is no prebuilt binary for this platform".to_string()),
        };
        let (extension, file_type) = match os {
            zed::Os::Windows => ("zip", zed::DownloadedFileType::Zip),
            _ => ("tar.gz", zed::DownloadedFileType::GzipTar),
        };

        // naming scheme from github
        let asset_name = format!("{SERVER_BINARY}-{target}.{extension}");
        let asset = release
            .assets
            .iter()
            .find(|asset| asset.name == asset_name)
            .ok_or_else(|| format!("release {} has no asset {asset_name}", release.version))?;

        let version_dir = format!("{DOWNLOAD_DIR_PREFIX}{}", release.version);
        let binary_path = format!("{version_dir}/{}", binary_file_name(os));

        if !is_file(&binary_path) {
            zed::set_language_server_installation_status(
                language_server_id,
                &zed::LanguageServerInstallationStatus::Downloading,
            );
            zed::download_file(&asset.download_url, &version_dir, file_type)
                .map_err(|err| format!("failed to download {asset_name}: {err}"))?;
            zed::make_file_executable(&binary_path)?;

            // cleaning
            // remove older versions
            for entry in fs::read_dir(".").map_err(|err| err.to_string())?.flatten() {
                let name = entry.file_name();
                let name = name.to_string_lossy();
                if name.starts_with(DOWNLOAD_DIR_PREFIX) && name != version_dir {
                    fs::remove_dir_all(entry.path()).ok();
                }
            }
        }

        Ok(binary_path)
    }
}

fn binary_file_name(os: zed::Os) -> String {
    match os {
        zed::Os::Windows => format!("{SERVER_BINARY}.exe"),
        _ => SERVER_BINARY.to_string(),
    }
}

fn is_file(path: &str) -> bool {
    fs::metadata(path).is_ok_and(|metadata| metadata.is_file())
}

/// The binary in an existing download directory, if there is one.
fn previously_downloaded_binary() -> Option<String> {
    let (os, _) = zed::current_platform();
    fs::read_dir(".")
        .ok()?
        .flatten()
        .filter(|entry| {
            entry
                .file_name()
                .to_string_lossy()
                .starts_with(DOWNLOAD_DIR_PREFIX) // ned_ls-
        })
        .map(|entry| {
            format!(
                "{}/{}",
                entry.file_name().to_string_lossy(),
                binary_file_name(os)
            )
        })
        .find(|path| is_file(path))
}

impl zed::Extension for NedLsExtension {
    fn new() -> Self {
        Self {
            cached_binary_path: None,
        }
    }

    fn language_server_command(
        &mut self,
        language_server_id: &LanguageServerId,
        worktree: &zed::Worktree,
    ) -> Result<zed::Command> {
        let (command, args) = self.server_binary(language_server_id, worktree)?;

        Ok(zed::Command {
            command,
            args,
            env: worktree.shell_env(),
        })
    }

    fn language_server_workspace_configuration(
        &mut self,
        _language_server_id: &LanguageServerId,
        worktree: &zed::Worktree,
    ) -> Result<Option<zed::serde_json::Value>> {
        Ok(LspSettings::for_worktree(SERVER_ID, worktree)
            .ok()
            .and_then(|settings| settings.settings))
    }

    fn language_server_initialization_options(
        &mut self,
        _language_server_id: &LanguageServerId,
        worktree: &zed::Worktree,
    ) -> Result<Option<zed::serde_json::Value>> {
        Ok(LspSettings::for_worktree(SERVER_ID, worktree)
            .ok()
            .and_then(|settings| settings.initialization_options))
    }
}

zed::register_extension!(NedLsExtension);
