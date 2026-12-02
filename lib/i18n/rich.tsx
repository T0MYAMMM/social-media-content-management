import * as React from "react";

/**
 * Fill `{name}` placeholders with React nodes (a link, a bold word) while the
 * sentence itself stays in the dictionary. Strings and numbers work too.
 */
export function rich(template: string, parts: Record<string, React.ReactNode>): React.ReactNode {
  return template.split(/(\{\w+\})/g).map((piece, i) => {
    const match = /^\{(\w+)\}$/.exec(piece);
    if (match && match[1] in parts) return <React.Fragment key={i}>{parts[match[1]]}</React.Fragment>;
    return piece;
  });
}
