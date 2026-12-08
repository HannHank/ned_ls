; type references: field types and base types
(type) @type
(extends) @type

; namespace and imports
(namespace name: (name) @type)
(import name: (name) @type)

; declarations
(message name: (name) @type)
(packet name: (name) @type)
(class name: (name) @type)
(struct name: (name) @type)
(enum name: (name) @type)
(message_decl name: (name) @type)
(packet_decl name: (name) @type)
(class_decl name: (name) @type)
(struct_decl name: (name) @type)
(enum_decl name: (name) @type)

; keywords
[
  "namespace"
  "import"
  "cplusplus"
  "message"
  "packet"
  "class"
  "struct"
  "enum"
  "extends"
  "abstract"
  "const"
  "noncobject"
] @keyword

; primitive field types
[
  "bool"
  "char"
  "short"
  "int"
  "long"
  "unsigned"
  "float"
  "double"
  "string"
] @type.builtin

; fields, and enum values (fields inside an enum body)
(field name: (name) @property)
(enum (body (field name: (name) @constant)))

; properties: @packetData, @customize(true), @sizeType(size_t), ...
(property "@" @attribute)
(property name: (name) @attribute)
(property_key name: (name) @property)

; literals
[
  "true"
  "false"
] @boolean

(number) @number
(string) @string
(char) @string

(comment) @comment

; operators
[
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
  "&&"
  "||"
  "!"
  "&"
  "|"
  "~"
  "<<"
  ">>"
  "?"
  "#"
  "##"
] @operator

; punctuation
[
  "{"
  "}"
  "{{"
  "}}"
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
  "::"
] @punctuation.delimiter
