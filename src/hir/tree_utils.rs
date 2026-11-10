use ropey::Rope;

use crate::{db::Db, hir};

pub fn child_field_name<'db>(
    db: &'db dyn Db,
    field_name: &str,
    node: tree_sitter::Node,
    rope: &Rope,
) -> Option<NodeContent<'db>> {
    let child = node.child_by_field_name(field_name.as_bytes())?;

    extract_field(db, &child, rope)
}

pub fn text_for_node(node: &tree_sitter::Node, rope: &Rope) -> Option<String> {
    let start = node.start_byte();
    let end = node.end_byte();

    if start > rope.len_bytes() || end > rope.len_bytes() || start > end {
        return None;
    }

    // to_string() is more robust than as_str()
    Some(rope.byte_slice(start..end).to_string())
}

pub struct NodeContent<'a> {
    pub word: hir::Word<'a>,
    pub span: hir::Span,
}

pub fn extract_field<'db>(
    db: &'db dyn Db,
    node: &tree_sitter::Node,
    rope: &Rope,
) -> Option<NodeContent<'db>> {
    text_for_node(node, rope).map(|s| NodeContent {
        word: hir::Word::new(db, s),
        span: hir::Span::new(node.start_byte(), node.end_byte()),
    })
}

/// The symbol under the cursor, shared by goto definition and hover
pub struct SymbolAtCursor<'a> {
    /// named node at the cursor → passed to the resolver
    pub node: tree_sitter::Node<'a>,
    /// its `name` child if it has one, otherwise the node itself (for example a qualified type reference)
    pub name_node: tree_sitter::Node<'a>,
    pub word: String,
}

pub fn symbol_at_cursor<'a>(
    ast: &'a tree_sitter::Tree,
    byte_offset: usize,
    rope: &Rope,
) -> Option<SymbolAtCursor<'a>> {
    let mut node = ast
        .root_node()
        .descendant_for_byte_range(byte_offset, byte_offset)?;

    // skipping over non-named nodes to get to the actual symbol node
    while !node.is_named()
        && let Some(parent) = node.parent()
    {
        node = parent;
    }

    let name_node = node.child_by_field_name("name").unwrap_or(node);
    let word = text_for_node(&name_node, rope)?;
    Some(SymbolAtCursor {
        node,
        name_node,
        word,
    })
}
