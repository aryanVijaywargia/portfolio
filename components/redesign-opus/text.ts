/** The content files use " - " as a dash. Set it as a comma in running text. */
export const prose = (text: string) => text.replace(/ - /g, ", ");
