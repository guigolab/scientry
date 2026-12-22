
// Function to read the TSV header and return column names
const readTsvHeader = (file: File): Promise<string[]> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = (event) => {
            if (!event.target?.result) return reject("File reading error");

            const text = event.target.result as string;
            const lines = text.split("\n");

            if (lines.length === 0) return reject("Empty file");

            const header = lines[0].trim().split("\t"); // Extract column names
            resolve(header);
        };

        reader.onerror = () => reject("File reading error");
        reader.readAsText(file);
    });
};

// Function to get all values of a specific column
const getColumnValues = (file: File, columnName: string): Promise<string[]> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = (event) => {
            if (!event.target?.result) return reject("File reading error");

            const text = event.target.result as string;
            const lines = text.split("\n");

            if (lines.length < 2) return reject("File does not contain enough data");

            const header = lines[0].trim().split("\t"); // Extract column names
            const columnIndex = header.indexOf(columnName);

            if (columnIndex === -1) return reject(`Column "${columnName}" not found`);

            const values = lines.slice(1) // Skip header
                .map(line => line.trim().split("\t")[columnIndex])
                .filter(value => value !== undefined && value !== ""); // Remove empty values
            const uniqueValues: Set<string> = new Set(values)
            resolve(Array.from(uniqueValues));
        };

        reader.onerror = () => reject("File reading error");
        reader.readAsText(file);
    });
};

type TSVRow = Record<string, string>

function normalizeLine(line: string) {
    return line.replace(/\r$/, '')
}

export function parseTSV(input: string) {
    const lines = input.split('\n').map(normalizeLine).filter(Boolean)
    if (!lines.length) {
        return { headers: [], rows: [] }
    }
    const headers = lines[0].split('\t').map(header => header.trim())
    const rows = lines.slice(1).map(line => {
        const values = line.split('\t')
        return headers.reduce<TSVRow>((acc, header, index) => {
            acc[header] = values[index] ?? ''
            return acc
        }, {})
    })
    return { headers, rows }
}

export function generateTSV(headers: string[], rows: TSVRow[]) {
    const sanitizedHeaders = headers.map(header => header.trim())
    const headerLine = sanitizedHeaders.join('\t')
    const body = rows.map(row => sanitizedHeaders.map(header => row[header] ?? '').join('\t'))
    return [headerLine, ...body].join('\n')
}

export function validateTSVHeaders(requiredHeaders: string[], providedHeaders: string[]) {
    const missing = requiredHeaders.filter(header => !providedHeaders.includes(header))
    return {
        valid: missing.length === 0,
        missing,
    }
}

// Export functions to use in components
export { readTsvHeader, getColumnValues };
