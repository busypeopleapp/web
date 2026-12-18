import { common, createLowlight } from 'lowlight';

/**
 * Syntax highlighting of the common languages: code blocks, the Markdown
 * view.
 */
export const lowlight = createLowlight(common);

/** Languages a code block can be highlighted as: the schema's ids. */
export const CODE_LANGUAGES: { id: string; label: string }[] = [
    { id: 'plaintext', label: 'Plain text' },
    { id: 'bash', label: 'Bash' },
    { id: 'c', label: 'C' },
    { id: 'cpp', label: 'C++' },
    { id: 'csharp', label: 'C#' },
    { id: 'css', label: 'CSS' },
    { id: 'go', label: 'Go' },
    { id: 'html', label: 'HTML' },
    { id: 'java', label: 'Java' },
    { id: 'javascript', label: 'JavaScript' },
    { id: 'json', label: 'JSON' },
    { id: 'kotlin', label: 'Kotlin' },
    { id: 'markdown', label: 'Markdown' },
    { id: 'php', label: 'PHP' },
    { id: 'python', label: 'Python' },
    { id: 'ruby', label: 'Ruby' },
    { id: 'rust', label: 'Rust' },
    { id: 'shell', label: 'Shell' },
    { id: 'sql', label: 'SQL' },
    { id: 'swift', label: 'Swift' },
    { id: 'typescript', label: 'TypeScript' },
    { id: 'xml', label: 'XML' },
    { id: 'yaml', label: 'YAML' },
];
