/** Render the briefing's Markdown with browser-created elements and text nodes. */
export function renderCompareBriefingMarkdownScript(): string {
  return String.raw`
    function appendBriefingInline(parent, text) {
      const tokens = /\x60(?<code>[^\x60]+)\x60|\*\*(?<bold>[^*]+)\*\*|(?<!\w)__(?<strong>[^_]+)__(?!\w)|\*(?<italic>[^*]+)\*|(?<!\w)_(?<emphasis>[^_]+)_(?!\w)/g;
      let offset = 0;
      for (const token of text.matchAll(tokens)) {
        if (token.index > offset) parent.append(text.slice(offset, token.index));
        const { code, bold, strong, italic, emphasis } = token.groups;
        const element = document.createElement(code ? 'code' : bold || strong ? 'strong' : 'em');
        if (code) element.append(code);
        else appendBriefingInline(element, bold ?? strong ?? italic ?? emphasis);
        parent.append(element);
        offset = token.index + token[0].length;
      }
      if (offset < text.length) parent.append(text.slice(offset));
    }

    function closesBriefingCodeFence(line, fence) {
      const marker = /^ {0,3}(\x60{3,}|~{3,})[ \t]*$/.exec(line)?.[1];
      return marker && marker[0] === fence[0] && marker.length >= fence.length;
    }

    function renderCompareBriefingMarkdown(source) {
      const lines = source.split(/\r\n?|\n/);
      const blocks = [];
      let paragraph;
      let list;

      for (let index = 0; index < lines.length; index++) {
        const line = lines[index];
        const item = /^ {0,3}(?:(\d{1,9})[.)]|[-+*])[ \t]+(.+)$/.exec(line);
        if (item) {
          const tag = item[1] === undefined ? 'ul' : 'ol';
          if (!list || list.tagName.toLowerCase() !== tag) {
            list = document.createElement(tag);
            if (tag === 'ol') list.start = Number(item[1]);
            blocks.push(list);
          }
          const entry = document.createElement('li');
          appendBriefingInline(entry, item[2]);
          list.append(entry);
          paragraph = undefined;
          continue;
        }
        list = undefined;

        if (!line.trim()) {
          paragraph = undefined;
          continue;
        }

        const fence = /^ {0,3}(\x60{3,}|~{3,})[^\x60]*$/.exec(line)?.[1];
        if (fence) {
          const firstCodeLine = ++index;
          while (index < lines.length && !closesBriefingCodeFence(lines[index], fence)) index++;
          const pre = document.createElement('pre');
          const code = document.createElement('code');
          code.append(lines.slice(firstCodeLine, index).join('\n'));
          pre.append(code);
          blocks.push(pre);
          paragraph = undefined;
          continue;
        }

        const heading = /^ {0,3}(#{1,6})[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/.exec(line);
        if (heading) {
          const title = document.createElement('h' + heading[1].length);
          appendBriefingInline(title, heading[2]);
          blocks.push(title);
          paragraph = undefined;
          continue;
        }

        if (paragraph) {
          paragraph.append('\n');
        } else {
          paragraph = document.createElement('p');
          blocks.push(paragraph);
        }
        appendBriefingInline(paragraph, line);
      }

      return blocks;
    }
  `;
}
