declare module 'jed' {
    interface IPluralForms {
        compile: (expression: string) => (n: number) => number;
    }

    interface IJed {
        PF: IPluralForms;
    }

    const Jed: IJed;
    export default Jed;
}
