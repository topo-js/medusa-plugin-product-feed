// Google and Meta want plain text: product descriptions are often HTML.
export const plainText = (html: string, max: number): string =>
  html
    .replace(/<(br|\/p|\/li|\/h\d)\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

export const escapeXml = (value: string): string =>
  value
    // Characters XML 1.0 does not allow, which some editors paste in.

    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(
      /[<>&"']/g,
      (c) =>
        ({
          "<": "&lt;",
          ">": "&gt;",
          "&": "&amp;",
          '"': "&quot;",
          "'": "&apos;",
        })[c]!,
    );

export const escapeCsv = (value: string): string =>
  /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

// "/{country_code}/products/{handle}" with the values given; unknown
// placeholders become empty and the double slashes they leave are removed.
export const fillPath = (
  template: string,
  values: Record<string, string | undefined>,
): string =>
  template
    .replace(/\{(\w+)\}/g, (_, key: string) =>
      encodeURIComponent(values[key] ?? ""),
    )
    .replace(/\/{2,}/g, "/");

export const joinUrl = (base: string, path: string): string =>
  `${base.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
