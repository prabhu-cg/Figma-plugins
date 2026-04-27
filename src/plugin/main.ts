// Plugin sandbox entry point — implemented in Plan 4
declare const figma: any;
declare const __html__: string;

figma.showUI(__html__, { width: 340, height: 480 });
