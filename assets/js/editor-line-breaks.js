// Keep extra empty WYSIWYG lines as inline <br> elements. The default
// serializer adds a newline after each <br>, which GFM hard_wrap counts twice.
// Mark only paragraphs we serialize ourselves; never rewrite user Markdown.
export function editorLineBreaks({eventEmitter}) {
  const marker = `<!--empty-line-${crypto.randomUUID()}-->`;
  eventEmitter.listen('beforeConvertWysiwygToMarkdown', markdown =>
    markdown.split(marker + '\n\n').join('<br>').split(marker).join('<br>'));
  return {toMarkdownRenderers: {
    paragraph({node, parent, index = 0}) {
      let following;
      if (parent?.type.name === 'doc') {
        for (let i = index + 1; i < parent.childCount; i++) {
          following = parent.child(i);
          if (following.childCount) break;
        }
      }
      if (parent?.type.name === 'doc' && !node.childCount && index > 0 &&
          !parent.child(index - 1).childCount &&
          following?.type.name === 'paragraph' && following.childCount) {
        return {rawHTML: [marker, '']};
      }
      return {};
    }
  }};
}
