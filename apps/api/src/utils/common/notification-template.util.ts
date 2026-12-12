import type { Prisma } from '@investment-platform/db';

export interface NotificationTemplate {
    title?: string;
    message?: string;
}

// `notificationTemplates` is admin-editable JSON, so read it defensively: only a
// template object with at least one non-empty string is usable.
export function pickTemplate(
    templates: Prisma.JsonValue | null | undefined,
    key: string,
): NotificationTemplate | null {
    if (!templates || typeof templates !== 'object' || Array.isArray(templates)) {
        return null;
    }

    const entry = (templates as Record<string, unknown>)[key];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        return null;
    }

    const { title, message } = entry as Record<string, unknown>;
    const template: NotificationTemplate = {
        title: typeof title === 'string' && title.trim() ? title.trim() : undefined,
        message:
            typeof message === 'string' && message.trim() ? message.trim() : undefined,
    };

    return template.title || template.message ? template : null;
}

// Fills `{placeholder}` tokens; unknown tokens are left as written.
export function fillTemplate(
    text: string,
    vars: Record<string, string>,
): string {
    return text.replace(/\{(\w+)\}/g, (token, key: string) =>
        key in vars ? vars[key] : token,
    );
}
