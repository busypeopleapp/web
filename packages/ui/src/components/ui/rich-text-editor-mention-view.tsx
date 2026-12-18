import { mentionReferenceKind } from '@busypeople/lib/documents/references';
import { HiddenReference } from '@busypeople/ui/components/hidden-reference';
import { ReferenceChip } from '@busypeople/ui/components/reference-chip';
import { cn } from '@busypeople/ui/lib/utils';

import { type NodeViewProps, NodeViewWrapper } from '@tiptap/react';

/**
 * A mention in rich text (a member, group, page, project or task): its
 * item's chip. One that comes without its item, or of a kind not known
 * here, says only what it is: nothing is asked for.
 */
export function MentionView({ node }: NodeViewProps) {
    const id = String(node.attrs.id ?? '');
    const kind = mentionReferenceKind(node.attrs.kind);

    return (
        <NodeViewWrapper
            as="span"
            className={cn(
                '[.ProseMirror-selectednode>&]:bg-accent',
                'rounded-full',
            )}
            contentEditable={false}
            data-slot="rich-text-editor-mention"
        >
            {kind && id ? (
                <ReferenceChip id={id} kind={kind} />
            ) : (
                <HiddenReference kind={kind} />
            )}
        </NodeViewWrapper>
    );
}
