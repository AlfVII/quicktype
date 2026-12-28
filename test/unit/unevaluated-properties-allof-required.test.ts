// A `required` property declared only inside an `allOf` member is specified
// when the object is sealed with `unevaluatedProperties: false`: the
// properties of in-place subschemas count as evaluated.  Since
// `unevaluatedProperties` started to be honoured (26.0.0) such schemas failed
// with "Can't have non-specified required properties but forbidden
// additionalTypes".

import {
    FetchingJSONSchemaStore,
    InputData,
    JSONSchemaInput,
    quicktype,
} from "quicktype-core";
import { describe, expect, test } from "vitest";

async function generateTypeScript(schema: object): Promise<string> {
    const schemaInput = new JSONSchemaInput(new FetchingJSONSchemaStore());
    await schemaInput.addSource({
        name: "Root",
        schema: JSON.stringify(schema),
    });
    const inputData = new InputData();
    inputData.addInput(schemaInput);

    const result = await quicktype({
        inputData,
        lang: "typescript",
        rendererOptions: { "just-types": "true" },
    });
    return result.lines.join("\n");
}

function partInterface(output: string): string {
    const match = /export interface Part \{[^}]*\}/.exec(output);
    if (match === null) {
        throw new Error(`no Part interface in output:\n${output}`);
    }
    return match[0];
}

describe("unevaluatedProperties with required properties from allOf", () => {
    test("a required property declared in an allOf member is typed and required", async () => {
        const output = await generateTypeScript({
            type: "object",
            properties: { part: { $ref: "#/$defs/part" } },
            $defs: {
                part: {
                    allOf: [
                        {
                            type: "object",
                            properties: { partNumber: { type: "string" } },
                        },
                        {
                            type: "object",
                            properties: { technology: { type: "string" } },
                        },
                    ],
                    unevaluatedProperties: false,
                    required: ["technology"],
                },
            },
        });

        const part = partInterface(output);
        expect(part).toMatch(/\btechnology: +string;/);
        expect(part).toMatch(/\bpartNumber\?: +string;/);
        // Sealed: no index signature.
        expect(part).not.toContain("[property: string]");
    });

    test("a required property declared behind a $ref in allOf is typed", async () => {
        const output = await generateTypeScript({
            type: "object",
            properties: { part: { $ref: "#/$defs/part" } },
            $defs: {
                base: {
                    type: "object",
                    properties: { partNumber: { type: "string" } },
                },
                part: {
                    allOf: [
                        { $ref: "#/$defs/base" },
                        {
                            type: "object",
                            properties: { technology: { type: "string" } },
                        },
                    ],
                    unevaluatedProperties: false,
                    required: ["technology", "partNumber"],
                },
            },
        });

        const part = partInterface(output);
        expect(part).toMatch(/\btechnology: +string;/);
        expect(part).toMatch(/\bpartNumber: +string;/);
    });

    test("a required property declared nowhere is still an error", async () => {
        await expect(
            generateTypeScript({
                type: "object",
                properties: { part: { $ref: "#/$defs/part" } },
                $defs: {
                    part: {
                        allOf: [
                            {
                                type: "object",
                                properties: { partNumber: { type: "string" } },
                            },
                        ],
                        unevaluatedProperties: false,
                        required: ["technology"],
                    },
                },
            }),
        ).rejects.toThrow(/non-specified required properties/);
    });
});
