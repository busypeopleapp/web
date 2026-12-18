export const lazy = (
    importFn: () => Promise<{ default: React.ComponentType }>,
) => ({
    lazy: async () => {
        const { default: Component } = await importFn();
        return { Component };
    },
});
