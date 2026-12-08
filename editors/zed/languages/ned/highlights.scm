; comments
(comment) @comment
(inline_comment) @comment

; keywords
[
  "import"
  "package"
  "simple"
  "module"
  "network"
  "channel"
  "moduleinterface"
  "channelinterface"
  "extends"
  "like"
  "parameters"
  "gates"
  "submodules"
  "connections"
  "types"
  "for"
  "if"
  "volatile"
  "default"
  "ask"
  "index"
  "typename"
] @keyword

(allowunconnected) @keyword

; gate direction: input / output / inout
(gate type: (type) @keyword)

[
  "this"
  "parent"
] @variable.special

[
  "sizeof"
  "exists"
  "xmldoc"
] @function.builtin

; parameter types
[
  "bool"
  "int"
  "double"
  "string"
  "xml"
  "object"
] @type.builtin

; literals
[
  "true"
  "false"
] @boolean

[
  "nan"
  "inf"
  "null"
  "nullptr"
  "undefined"
] @constant.builtin

(quantity) @number
(int_literal) @number
(real_literal) @number
(string_literal) @string
(xml_literal) @string.special

; declarations; a `module` node with a "module" keyword child is a declaration,
; without it is a module reference in a connection
(simple name: (name) @type)
(module "module" name: (name) @type)
(network name: (name) @type)
(channel name: (name) @type)
(moduleinterface name: (name) @type)

; type references
(extends) @type
(implements) @type
(like_type) @type
(submodule type: (type) @type)
(connection name: (name) @type)
(import name: (name) @type)
(package name: (name) @type)

; parameters
(parameter parameter_signature_name: (name) @property)
(pattern_name) @property
(tag name: (name) @property)
(param_name) @variable

; submodules and gates
(submodule name: (name) @variable)
(src module: (module name: (name) @variable))
(dest module: (module name: (name) @variable))
(gate name: (name) @variable)

; properties: @display, @class, @unit, ...
; `name:` on property is rejected as impossible by tree-sitter, so match by position
(property "@" @attribute . (name) @attribute)
(inline_properties "@" @attribute name: (name) @attribute)

; operators
[
  "-->"
  "<--"
  "<-->"
  ".."
  "="
  "+"
  "-"
  "*"
  "/"
  "%"
  "^"
  "=="
  "!="
  "<"
  "<="
  ">"
  ">="
  "<=>"
  "&&"
  "||"
  "^^"
  "!"
  "&"
  "|"
  "~"
  "<<"
  ">>"
  "?"
] @operator

(plusplus) @operator

; punctuation
[
  "{"
  "}"
  "["
  "]"
  "("
  ")"
] @punctuation.bracket

[
  ";"
  ","
  "."
  ":"
] @punctuation.delimiter
