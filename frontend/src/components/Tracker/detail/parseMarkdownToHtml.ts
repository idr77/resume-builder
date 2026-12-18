export const parseMarkdownToHtml = (md: string) => {
  if (!md) return '';

  const escaped = md
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const lines = escaped.split('\n');
  let inList = false;
  const processedLines: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();

    if (trimmed.startsWith('### ')) {
      if (inList) {
        processedLines.push('</ul>');
        inList = false;
      }
      const headerText = trimmed.substring(4);
      processedLines.push(
        `<h4 style="color: #80397b; font-size: 14px; font-weight: bold; margin-top: 14px; margin-bottom: 6px; font-family: 'Segoe UI', sans-serif;">${headerText}</h4>`
      );
      continue;
    }
    if (trimmed.startsWith('## ')) {
      if (inList) {
        processedLines.push('</ul>');
        inList = false;
      }
      const headerText = trimmed.substring(3);
      processedLines.push(
        `<h3 style="color: #80397b; font-size: 16px; font-weight: bold; margin-top: 16px; margin-bottom: 8px; font-family: 'Segoe UI', sans-serif;">${headerText}</h3>`
      );
      continue;
    }
    if (trimmed.startsWith('# ')) {
      if (inList) {
        processedLines.push('</ul>');
        inList = false;
      }
      const headerText = trimmed.substring(2);
      processedLines.push(
        `<h2 style="color: #80397b; font-size: 18px; font-weight: bold; margin-top: 18px; margin-bottom: 10px; font-family: 'Segoe UI', sans-serif;">${headerText}</h2>`
      );
      continue;
    }

    const listMatch = line.match(/^(\s*)([-*+])\s+(.*)$/);
    if (listMatch) {
      if (!inList) {
        processedLines.push(
          '<ul style="margin: 4px 0 12px 20px; padding: 0; list-style-type: disc; font-family: \'Segoe UI\', sans-serif;">'
        );
        inList = true;
      }
      const content = listMatch[3];
      let inlineItem = content;
      inlineItem = inlineItem.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
      inlineItem = inlineItem.replace(/__(.*?)__/g, '<strong>$1</strong>');
      inlineItem = inlineItem.replace(/\*(.*?)\*/g, '<em>$1</em>');
      inlineItem = inlineItem.replace(/_(.*?)_/g, '<em>$1</em>');
      inlineItem = inlineItem.replace(
        /`(.*?)`/g,
        '<code style="background-color: #f3f4f6; color: #1f2937; padding: 2px 4px; border-radius: 4px; font-family: monospace; font-size: 12px;">$1</code>'
      );
      processedLines.push(
        `<li style="margin-bottom: 4px; font-family: 'Segoe UI', sans-serif; font-size: 13px; color: #374151;">${inlineItem}</li>`
      );
      continue;
    } else if (inList) {
      processedLines.push('</ul>');
      inList = false;
    }

    let inlineLine = line;
    inlineLine = inlineLine.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    inlineLine = inlineLine.replace(/__(.*?)__/g, '<strong>$1</strong>');
    inlineLine = inlineLine.replace(/\*(.*?)\*/g, '<em>$1</em>');
    inlineLine = inlineLine.replace(/_(.*?)_/g, '<em>$1</em>');
    inlineLine = inlineLine.replace(
      /`(.*?)`/g,
      '<code style="background-color: #f3f4f6; color: #1f2937; padding: 2px 4px; border-radius: 4px; font-family: monospace; font-size: 12px;">$1</code>'
    );

    if (trimmed === '') {
      processedLines.push('<br />');
    } else {
      processedLines.push(
        `<div style="margin-bottom: 4px; font-family: 'Segoe UI', sans-serif; font-size: 13px; color: #374151;">${inlineLine}</div>`
      );
    }
  }

  if (inList) {
    processedLines.push('</ul>');
  }

  return processedLines.join('\n');
};
