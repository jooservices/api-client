// ESLint rule rejecting hard-coded user-visible strings in JSX text and text attributes.
const HAS_LETTERS = /[A-Za-z]/;
const TEXT_ATTRIBUTES = new Set([
  'aria-label',
  'aria-placeholder',
  'aria-roledescription',
  'aria-valuetext',
  'placeholder',
  'title',
  'alt',
  'label',
]);

function hasHardcodedText(text) {
  return typeof text === 'string' && HAS_LETTERS.test(text);
}

function findLiteralNodes(expr) {
  if (expr.type === 'Literal') return hasHardcodedText(expr.value) ? [expr] : [];
  if (expr.type === 'TemplateLiteral') {
    return expr.quasis.some((q) => hasHardcodedText(q.value.cooked)) ? [expr] : [];
  }
  if (expr.type === 'ConditionalExpression') {
    return [...findLiteralNodes(expr.consequent), ...findLiteralNodes(expr.alternate)];
  }
  if (expr.type === 'LogicalExpression') {
    return [...findLiteralNodes(expr.left), ...findLiteralNodes(expr.right)];
  }
  return [];
}

function attributeName(attr) {
  return attr.name.type === 'JSXIdentifier' ? attr.name.name : '';
}

export const noLiteralJsxStringRule = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      hardcoded: 'Hard-coded user-visible string in JSX; externalise it to the message catalogue with t(...).',
    },
  },
  create(context) {
    const report = (node) => context.report({ node, messageId: 'hardcoded' });
    return {
      JSXText(node) {
        if (hasHardcodedText(node.value)) report(node);
      },
      JSXAttribute(node) {
        if (!TEXT_ATTRIBUTES.has(attributeName(node)) || !node.value) return;
        if (node.value.type === 'Literal') {
          if (hasHardcodedText(node.value.value)) report(node.value);
          return;
        }
        if (node.value.type === 'JSXExpressionContainer') {
          for (const target of findLiteralNodes(node.value.expression)) report(target);
        }
      },
      JSXExpressionContainer(node) {
        if (node.parent.type !== 'JSXElement' && node.parent.type !== 'JSXFragment') return;
        for (const target of findLiteralNodes(node.expression)) report(target);
      },
    };
  },
};
