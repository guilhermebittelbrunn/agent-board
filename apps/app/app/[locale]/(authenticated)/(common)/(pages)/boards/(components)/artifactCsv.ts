export type CsvPreview = {
    header: string[];
    rows: string[][];
    totalRows: number;
};

type CsvState = {
    records: string[][];
    record: string[];
    field: string;
    quoted: boolean;
};

function endField(state: CsvState) {
    state.record.push(state.field);
    state.field = "";
}

function endRecord(state: CsvState) {
    endField(state);
    state.records.push(state.record);
    state.record = [];
}

/** Returns how many extra characters the step consumed. */
function step(state: CsvState, char: string, next: string | undefined): number {
    if (state.quoted) {
        if (char !== '"') {
            state.field += char;
            return 0;
        }
        if (next === '"') {
            state.field += '"';
            return 1;
        }
        state.quoted = false;
        return 0;
    }
    if (char === '"') {
        state.quoted = true;
    } else if (char === ",") {
        endField(state);
    } else if (char === "\n") {
        endRecord(state);
    } else if (char !== "\r") {
        state.field += char;
    }
    return 0;
}

/** Comma separated, `"` quoting with `""` as an escaped quote, line breaks allowed inside quotes. */
function parseCsvRecords(content: string): string[][] {
    const state: CsvState = {
        records: [],
        record: [],
        field: "",
        quoted: false,
    };
    for (let index = 0; index < content.length; index++) {
        index += step(state, content[index] ?? "", content[index + 1]);
    }
    if (state.field !== "" || state.record.length > 0) {
        endRecord(state);
    }
    return state.records;
}

/** The first record is the header; `rows` is cut at `maxRows` while `totalRows` counts them all. */
export function parseCsvPreview(content: string, maxRows: number): CsvPreview {
    const [header = [], ...data] = parseCsvRecords(content);
    return { header, rows: data.slice(0, maxRows), totalRows: data.length };
}
