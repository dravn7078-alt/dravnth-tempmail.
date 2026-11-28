import sanitizeHtml from "sanitize-html";

// Sanitasi HTML email di server. Script, iframe, form, handler on*, dan URL javascript: dibuang.
// Hasilnya ditampilkan di iframe sandbox kosong sebagai lapisan kedua.
export function sanitizeEmailHtml(html: string | null): string {
  if (!html) return "";
  return sanitizeHtml(html, {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat(["img", "style", "center", "font"]),
    allowedAttributes: {
      "*": ["style", "class", "align", "width", "height", "color", "bgcolor"],
      a: ["href", "name", "target", "rel", "title"],
      img: ["src", "alt", "width", "height", "title"],
      td: ["colspan", "rowspan", "valign"],
      th: ["colspan", "rowspan", "valign"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: { img: ["https"] },
    allowProtocolRelative: false,
    disallowedTagsMode: "discard",
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", { target: "_blank", rel: "noopener noreferrer nofollow" }),
    },
  });
}
