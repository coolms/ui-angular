/**
 * A column's label inside a sentence: its first letter lower case ("Module" reads "module"), unless the label opens
 * with an abbreviation ("URL", "ID"), which keeps its capitals.
 */
export function inSentence(label: string): string {
    if (label.length > 1 && label[1] === label[1].toUpperCase() && label[1] !== label[1].toLowerCase()) return label;
    return label.charAt(0).toLowerCase() + label.slice(1);
}

/** A filter that holds nothing yet: "Any module", or "Any" for a column with no label. */
export function anyOf(label: string | null | undefined): string {
    return label ? `Any ${inSentence(label)}` : 'Any';
}
