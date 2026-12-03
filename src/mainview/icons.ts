const paths = {
  stand: '<circle cx="12" cy="4.5" r="2"></circle><path d="m5 8 7 4 7-4M12 12v4m0 0-5 5m5-5 5 5"></path>',
  water: '<path d="M12 3c-2 3-7 8-7 12a7 7 0 0 0 14 0c0-4-5-9-7-12Z"></path><path d="M8 15a4 4 0 0 0 4 4"></path>',
  custom: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"></path>',
};
export function reminderIcon(id: string): string {
  return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (id === "stand" ? paths.stand : id === "water" ? paths.water : paths.custom) + '</svg>';
}
