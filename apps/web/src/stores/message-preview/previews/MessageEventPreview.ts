/*
Copyright 2024 New Vector Ltd.
Copyright 2020 The Matrix.org Foundation C.I.C.

SPDX-License-Identifier: AGPL-3.0-only OR GPL-3.0-only OR LicenseRef-Element-Commercial
Please see LICENSE files in the repository root for full details.
*/

import { type MatrixEvent, MsgType, RelationType } from "matrix-js-sdk/src/matrix";
import { sanitizeHtml } from "@element-hq/element-web-shared-utils";

import { type Preview } from "./Preview";
import { type TagID } from "../../room-list-v3/skip-list/tag";
import { _t, sanitizeForTranslation } from "../../../languageHandler";
import { getSenderName, isSelf, shouldPrefixMessagesIn } from "./utils";
import { stripHTMLReply, stripPlainReply } from "../../../utils/Reply";

/**
 * Writes the number of each ordered list item in front of its text, as the rendered message shows it,
 * because the text content of the HTML does not include the numbers.
 */
function numberOrderedListItems(doc: Document): void {
    for (const list of Array.from(doc.querySelectorAll("ol"))) {
        const start = Number.parseInt(list.getAttribute("start") ?? "", 10);
        let number = Number.isNaN(start) ? 1 : start;
        for (const item of Array.from(list.children)) {
            if (item.localName !== "li") continue;
            item.prepend(doc.createTextNode(`${number}. `));
            number++;
        }
    }
}

export class MessageEventPreview implements Preview {
    public getTextFor(event: MatrixEvent, tagId?: TagID, isThread?: boolean): string | null {
        let eventContent = event.getContent();

        if (event.isRelation(RelationType.Replace)) {
            // It's an edit, generate the preview on the new text
            eventContent = event.getContent()["m.new_content"];
        }

        if (!eventContent?.["body"]) return null; // invalid for our purposes

        // The body of a decryption failure is an English placeholder set by the js-sdk
        let body = event.isDecryptionFailure()
            ? _t("timeline|decryption_failure|unable_to_decrypt")
            : eventContent["body"].trim();
        if (!body) return null; // invalid event, no preview
        // A msgtype is actually required in the spec but the app is a bit softer on this requirement
        const msgtype = eventContent["msgtype"] ?? MsgType.Text;

        const hasHtml = eventContent.format === "org.matrix.custom.html" && eventContent.formatted_body;
        if (hasHtml) {
            body = eventContent.formatted_body;
        }

        // XXX: Newer relations have a getRelation() function which is not compatible with replies.
        if (event.getWireContent()["m.relates_to"]?.["m.in_reply_to"]) {
            // If this is a reply, get the real reply and use that
            if (hasHtml) {
                body = (stripHTMLReply(body) || "").trim();
            } else {
                body = (stripPlainReply(body) || "").trim();
            }
            if (!body) return null; // invalid event, no preview
        }

        if (hasHtml) {
            // Remove every tag except ordered lists, which are kept so that their item numbers can be added below.
            // Line breaks are replaced before the tags are removed.
            const sanitised = sanitizeHtml(body.replace(/<br\/?>/gi, "\n"), {
                allowedTags: ["ol", "li"],
                allowedAttributes: { ol: ["start"] },
                selfClosing: [],
            });
            // run it through DOMParser to fixup encoded html entities
            const doc = new DOMParser().parseFromString(sanitised, "text/html");
            numberOrderedListItems(doc);
            body = doc.documentElement.textContent;
        }

        body = sanitizeForTranslation(body);

        if (msgtype === MsgType.Emote) {
            return _t("event_preview|m.emote", { senderName: getSenderName(event), emote: body });
        }

        const roomId = event.getRoomId();

        if (isThread || isSelf(event) || (roomId && !shouldPrefixMessagesIn(roomId, tagId))) {
            return body;
        } else {
            return _t("event_preview|m.text", { senderName: getSenderName(event), message: body });
        }
    }
}
