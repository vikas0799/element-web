/*
Copyright 2024 New Vector Ltd.
Copyright 2022 The Matrix.org Foundation C.I.C.

SPDX-License-Identifier: AGPL-3.0-only OR GPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

// @vitest-environment happy-dom

import { describe, it, expect, beforeAll } from "vitest";
import { RelationType } from "matrix-js-sdk/src/matrix";
import { DecryptionFailureCode } from "matrix-js-sdk/src/crypto-api";
import { mkDecryptionFailureMatrixEvent } from "matrix-js-sdk/src/testing";
import { mkEvent, stubClient } from "test-utils";

// Import directly from the file to avoid circular dependencies with MessagePreviewStore
import { MessageEventPreview } from "./MessageEventPreview";

describe("MessageEventPreview", () => {
    const preview = new MessageEventPreview();
    const userId = "@user:example.com";

    beforeAll(() => {
        stubClient();
    });

    describe("getTextFor", () => {
        it("when called with an event with empty content should return null", () => {
            const event = mkEvent({
                event: true,
                content: {},
                user: userId,
                type: "m.room.message",
            });
            expect(preview.getTextFor(event)).toBeNull();
        });

        it("when called with an event with empty body should return null", () => {
            const event = mkEvent({
                event: true,
                content: {
                    body: "",
                },
                user: userId,
                type: "m.room.message",
            });
            expect(preview.getTextFor(event)).toBeNull();
        });

        it("when called with an event with body should return »user: body«", () => {
            const event = mkEvent({
                event: true,
                content: {
                    body: "test body",
                },
                user: userId,
                type: "m.room.message",
            });
            expect(preview.getTextFor(event)).toBe(`${userId}: test body`);
        });

        it("when called for a replaced event with new content should return the new content body", () => {
            const event = mkEvent({
                event: true,
                content: {
                    ["m.new_content"]: {
                        body: "test new content body",
                    },
                    ["m.relates_to"]: {
                        rel_type: RelationType.Replace,
                        event_id: "$asd123",
                    },
                },
                user: userId,
                type: "m.room.message",
            });
            expect(preview.getTextFor(event)).toBe(`${userId}: test new content body`);
        });

        it("should show the numbers of a numbered list", () => {
            const event = mkEvent({
                event: true,
                content: {
                    body: "1. First\n2. Second",
                    format: "org.matrix.custom.html",
                    formatted_body: "<ol>\n<li>First</li>\n<li>Second</li>\n</ol>\n",
                },
                user: userId,
                type: "m.room.message",
            });
            expect(preview.getTextFor(event)).toMatch(/1\. First\s+2\. Second/);
        });

        it("should number a numbered list from its start attribute", () => {
            const event = mkEvent({
                event: true,
                content: {
                    body: "3. Third\n4. Fourth",
                    format: "org.matrix.custom.html",
                    formatted_body: '<ol start="3">\n<li>Third</li>\n<li>Fourth</li>\n</ol>\n',
                },
                user: userId,
                type: "m.room.message",
            });
            expect(preview.getTextFor(event)).toMatch(/3\. Third\s+4\. Fourth/);
        });

        it("should not number the items of a bulleted list", () => {
            const event = mkEvent({
                event: true,
                content: {
                    body: "* Apples\n* Pears",
                    format: "org.matrix.custom.html",
                    formatted_body: "<ul>\n<li>Apples</li>\n<li>Pears</li>\n</ul>\n",
                },
                user: userId,
                type: "m.room.message",
            });
            const text = preview.getTextFor(event);
            expect(text).toMatch(/Apples\s+Pears/);
            expect(text).not.toMatch(/\d\. /);
        });

        it("should return »user: Unable to decrypt message« for a decryption failure", async () => {
            const event = await mkDecryptionFailureMatrixEvent({
                code: DecryptionFailureCode.MEGOLM_UNKNOWN_INBOUND_SESSION_ID,
                msg: "The sender's device has not sent us the keys for this message.",
                roomId: "!room:example.com",
                sender: userId,
            });
            expect(preview.getTextFor(event)).toBe(`${userId}: Unable to decrypt message`);
        });
    });
});
