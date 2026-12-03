// Quiet 24-unit pictograms; shared stroke and optical weight, no colored icon tiles.
const paths = {
  stand:
    '<circle cx="12" cy="4" r="1.6"></circle><path d="M8 8h8M12 8v8m0 0-4 5m4-5 4 5"></path>',
  water:
    '<path d="M12 3C10 6 5.5 10.5 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10.5 14 6 12 3Z"></path><path d="M9 15a3 3 0 0 0 3 3"></path>',
  custom: '<circle cx="12" cy="12" r="8"></circle><path d="M12 7v5h4"></path>',
};
export function reminderIcon(id: string): string {
  return (
    '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    (id === "stand"
      ? paths.stand
      : id === "water"
        ? paths.water
        : paths.custom) +
    "</svg>"
  );
}
