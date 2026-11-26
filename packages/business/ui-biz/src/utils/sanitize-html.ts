/**
 * 轻量 HTML 净化（DOMParser 白名单兜底）
 *
 * 服务端已对协议与公告内容做转义与白名单清洗，这里作为前端第二道防线：
 * - 只保留排版类标签；script/style/iframe/object/embed/form/svg/math 等一律移除
 * - 移除 on* 事件属性、srcdoc 以及 javascript:/vbscript:/data:text/html 协议
 *
 * 用法：md-editor-v3 的 MdPreview/MdEditor 传入 `:sanitize="sanitizeHtml"`。
 */
const ALLOWED_TAGS = new Set([
  'a',
  'b',
  'blockquote',
  'br',
  'caption',
  'cite',
  'code',
  'col',
  'colgroup',
  'dd',
  'del',
  'div',
  'dl',
  'dt',
  'em',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'i',
  'img',
  'ins',
  'kbd',
  'li',
  'mark',
  'ol',
  'p',
  'pre',
  'q',
  's',
  'small',
  'span',
  'strike',
  'strong',
  'sub',
  'sup',
  'table',
  'tbody',
  'td',
  'tfoot',
  'th',
  'thead',
  'tr',
  'u',
  'ul',
]);

const ALLOWED_ATTRS = new Set([
  'alt',
  'class',
  'colspan',
  'height',
  'href',
  'id',
  'rowspan',
  'src',
  'title',
  'width',
]);

const URL_ATTRS = new Set(['href', 'src']);

/** 危险协议前缀（大小写与空白已在比较前归一） */
const DANGEROUS_PROTOCOLS = ['javascript:', 'vbscript:', 'data:text/html'];

/**
 * 净化 HTML 字符串
 *
 * @param html 待净化的 HTML
 * @returns 仅含白名单标签与属性的安全 HTML
 */
export function sanitizeHtml(html: null | string | undefined): string {
  if (!html) {
    return '';
  }
  if (typeof window === 'undefined' || window.DOMParser === undefined) {
    return '';
  }
  const doc = new window.DOMParser().parseFromString(html, 'text/html');
  walkNode(doc.body);
  return doc.body.innerHTML;
}

/** 递归遍历并清理元素树（倒序迭代，避免边删边遍历时跳过节点） */
function walkNode(node: Element) {
  const children = node.children;
  for (let i = children.length - 1; i >= 0; i--) {
    const child = children[i]!;
    const tag = child.tagName.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) {
      child.remove();
      continue;
    }
    const attrs = child.attributes;
    for (let j = attrs.length - 1; j >= 0; j--) {
      const attr = attrs[j]!;
      const name = attr.name.toLowerCase();
      // 归一化: 去空白后再判协议, 防 `java\nscript:` 这类绕过
      const value = attr.value.replaceAll(/\s+/g, '').toLowerCase();
      const dangerousUrl = URL_ATTRS.has(name) && DANGEROUS_PROTOCOLS.some((p) => value.startsWith(p));
      if (name.startsWith('on') || !ALLOWED_ATTRS.has(name) || dangerousUrl) {
        child.removeAttribute(attr.name);
      }
    }
    walkNode(child);
  }
}
