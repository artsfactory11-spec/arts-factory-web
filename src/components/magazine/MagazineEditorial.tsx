'use client';

import React, { useMemo } from 'react';
import { motion, useScroll, useSpring } from 'framer-motion';

const ALLOWED_TAGS = new Set([
    'P', 'BR', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    'STRONG', 'B', 'EM', 'I', 'U', 'S', 'DEL',
    'BLOCKQUOTE', 'UL', 'OL', 'LI',
    'A', 'IMG', 'FIGURE', 'FIGCAPTION', 'HR', 'SPAN', 'DIV', 'PRE', 'CODE',
]);

const ALLOWED_ATTRS: Record<string, Set<string>> = {
    A: new Set(['href', 'title', 'target', 'rel']),
    IMG: new Set(['src', 'alt', 'title', 'width', 'height']),
};

function isSafeUrl(url: string, allowMailto = false): boolean {
    const trimmed = url.trim();
    if (!trimmed) return false;
    if (trimmed.startsWith('/') || trimmed.startsWith('#')) return true;
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return true;
        if (allowMailto && parsed.protocol === 'mailto:') return true;
        return false;
    } catch {
        return false;
    }
}

function sanitizeDomNode(node: Node, doc: Document): Node | null {
    if (node.nodeType === Node.TEXT_NODE) {
        return doc.createTextNode(node.textContent || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
        return null;
    }

    const el = node as Element;
    const tag = el.tagName.toUpperCase();

    if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'META', 'LINK', 'NOSCRIPT', 'SVG'].includes(tag)) {
        return null;
    }

    if (!ALLOWED_TAGS.has(tag)) {
        // 허용되지 않은 래퍼 태그는 자식 텍스트/안전 노드만 보존
        const frag = doc.createDocumentFragment();
        Array.from(el.childNodes).forEach((child) => {
            const cleanChild = sanitizeDomNode(child, doc);
            if (cleanChild) frag.appendChild(cleanChild);
        });
        return frag;
    }

    const cleanEl = doc.createElement(tag.toLowerCase());
    const allowedAttrSet = ALLOWED_ATTRS[tag];
    if (allowedAttrSet) {
        for (const attr of Array.from(el.attributes)) {
            const name = attr.name.toLowerCase();
            if (!allowedAttrSet.has(name)) continue;
            if (name === 'href') {
                if (isSafeUrl(attr.value, true)) {
                    cleanEl.setAttribute('href', attr.value.trim());
                }
            } else if (name === 'src') {
                if (isSafeUrl(attr.value, false)) {
                    cleanEl.setAttribute('src', attr.value.trim());
                }
            } else {
                cleanEl.setAttribute(name, attr.value);
            }
        }
    }

    if (tag === 'A' && cleanEl.getAttribute('target') === '_blank') {
        cleanEl.setAttribute('rel', 'noopener noreferrer');
    }

    Array.from(el.childNodes).forEach((child) => {
        const cleanChild = sanitizeDomNode(child, doc);
        if (cleanChild) cleanEl.appendChild(cleanChild);
    });

    return cleanEl;
}

function escapeHtmlText(str: string): string {
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function normalizePlainTextToHtml(raw: string): string {
    const hasBlockTag = /<\s*(p|div|h[1-6]|ul|ol|li|blockquote|pre|hr|br|figure|img)\b/i.test(raw);
    if (hasBlockTag) return raw;
    const paragraphs = raw
        .replace(/\r\n/g, '\n')
        .split(/\n{2,}/)
        .map((block) => block.trim())
        .filter(Boolean);
    if (paragraphs.length === 0) return '';
    return paragraphs
        .map((block) => `<p>${escapeHtmlText(block).replace(/\n/g, '<br />')}</p>`)
        .join('');
}

function sanitizeEditorialHtml(rawInput: string): string {
    if (!rawInput) return '';
    const rawHtml = normalizePlainTextToHtml(rawInput);

    // 클라이언트: 정식 DOMParser 기반 화이트리스트 트리 새니타이징
    if (typeof window !== 'undefined' && typeof DOMParser !== 'undefined') {
        try {
            const parser = new DOMParser();
            const parsed = parser.parseFromString(rawHtml, 'text/html');
            const outDoc = document.implementation.createHTMLDocument('');
            const container = outDoc.createElement('div');
            Array.from(parsed.body.childNodes).forEach((child) => {
                const clean = sanitizeDomNode(child, outDoc);
                if (clean) container.appendChild(clean);
            });
            return container.innerHTML;
        } catch {
            // 폴백으로 진행
        }
    }

    // SSR 폴백: 위험 태그·이벤트 핸들러·위험 URI 제거
    return rawHtml
        .replace(/<\s*(script|iframe|object|embed|form|style|link|meta|svg)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
        .replace(/<\s*(script|iframe|object|embed|form|link|meta|svg)[^>]*\/?>/gi, '')
        .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
        .replace(/(href|src)\s*=\s*(["'])\s*(?:javascript:|vbscript:|data:)[^"']*\2/gi, '$1="#"');
}

export default function MagazineEditorial({ content }: { content: string }) {
    const { scrollYProgress } = useScroll();
    const scaleX = useSpring(scrollYProgress, {
        stiffness: 100,
        damping: 30,
        restDelta: 0.001
    });

    const safeHtml = useMemo(() => sanitizeEditorialHtml(content), [content]);

    return (
        <>
            {/* Scroll Progress Bar */}
            <motion.div
                className="fixed top-0 left-0 right-0 h-1 bg-black z-[100] origin-left"
                style={{ scaleX }}
            />

            <div
                className="max-w-none font-light leading-relaxed text-gray-800 text-lg space-y-6
                [&_h1]:text-3xl [&_h1]:font-bold [&_h1]:tracking-tight [&_h1]:text-black [&_h1]:mt-12 [&_h1]:mb-4
                [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:tracking-tight [&_h2]:text-black [&_h2]:mt-10 [&_h2]:mb-4
                [&_h3]:text-xl [&_h3]:font-bold [&_h3]:text-black [&_h3]:mt-8 [&_h3]:mb-3
                [&_p]:text-gray-700 [&_p]:leading-loose [&_p]:mb-5
                [&_img]:rounded-[28px] [&_img]:shadow-xl [&_img]:my-12 [&_img]:max-w-full [&_img]:h-auto
                [&_strong]:font-bold [&_strong]:text-black
                [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-4
                [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:space-y-2
                [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:space-y-2
                [&_blockquote]:border-l-4 [&_blockquote]:border-black [&_blockquote]:bg-gray-50 [&_blockquote]:py-6 [&_blockquote]:px-8 [&_blockquote]:rounded-r-2xl [&_blockquote]:my-8 [&_blockquote]:text-gray-700"
                suppressHydrationWarning
                dangerouslySetInnerHTML={{ __html: safeHtml }}
            />
        </>
    );
}
