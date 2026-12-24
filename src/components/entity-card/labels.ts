
/** Every word EntityCard shows or reads out (English defaults). "{name}" placeholders; a function works too. */
export const entityLabels = {
  /** The card's accessible name, when the data has a kind. {kind}, {name} */
  card: "{kind}: {name}",
  /** The tag list's accessible name. */
  tags: "Tags",
  /** Fields past the maximum. {count} */
  notShown: "and {count} more",
};

export const entityParts = [
  "header", "avatar", "kind", "name", "subtitle", "status", "fields", "field", "label", "value", "hint", "meter", "tags", "tag",
  "footer", "owner", "ownerAvatar", "ownerName", "ownerRole", "links", "link",
] as const;
