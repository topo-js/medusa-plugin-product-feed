// Dotted paths into the record being exported, with `product` and `variant`
// as roots: "variant.ean", "product.metadata.gtin", "product.brand.name".

export const toPaths = (value?: string | string[]): string[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

// The value at a path, or undefined. Arrays are not walked.
export const getPath = (
  roots: Record<string, unknown>,
  path: string,
): unknown => {
  let current: unknown = roots;
  for (const key of path.split(".")) {
    if (current === null || typeof current !== "object") {
      return undefined;
    }

    current = (current as Record<string, unknown>)[key];
  }

  return current;
};

// The first path with a non-empty string or number, as a string.
export const firstValue = (
  roots: Record<string, unknown>,
  paths: string[],
): string | undefined => {
  for (const path of paths) {
    const value = getPath(roots, path);
    if (typeof value === "number" && Number.isFinite(value)) {
      return String(value);
    }

    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }

  return undefined;
};

// The query.graph product fields a path needs: "product.brand.name" ->
// "brand.name", "variant.metadata.x" -> "variants.metadata". Paths into
// metadata only need the metadata column, which the plugin always loads.
export const queryFieldsForPaths = (paths: string[]): string[] => {
  const fields = new Set<string>();
  for (const path of paths) {
    const [root, ...rest] = path.split(".");
    const metadata = rest.indexOf("metadata");
    const parts = metadata === -1 ? rest : rest.slice(0, metadata + 1);
    if (!parts.length) {
      continue;
    }

    if (root === "product") {
      fields.add(parts.join("."));
    } else if (root === "variant") {
      fields.add(["variants", ...parts].join("."));
    }
  }

  return [...fields];
};
