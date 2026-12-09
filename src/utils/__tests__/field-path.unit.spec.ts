import { firstValue, getPath, queryFieldsForPaths } from "../field-path";

describe("field paths", () => {
  const roots = {
    product: { metadata: { gtin: " 123 " }, brand: { name: "Acme" } },
    variant: { ean: "", upc: 42 },
  };

  it("reads nested values", () => {
    expect(getPath(roots, "product.brand.name")).toBe("Acme");
    expect(getPath(roots, "product.missing.name")).toBeUndefined();
  });

  it("returns the first non-empty value as a trimmed string", () => {
    expect(firstValue(roots, ["variant.ean", "variant.upc"])).toBe("42");
    expect(firstValue(roots, ["product.metadata.gtin"])).toBe("123");
    expect(firstValue(roots, ["variant.nothing"])).toBeUndefined();
  });

  it("turns paths into query.graph product fields", () => {
    expect(
      queryFieldsForPaths([
        "product.brand.name",
        "product.metadata.gtin",
        "variant.metadata.mpn",
        "variant.ean",
        "other.x",
      ]),
    ).toEqual(["brand.name", "metadata", "variants.metadata", "variants.ean"]);
  });
});
