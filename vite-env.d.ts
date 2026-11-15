/// <reference types="vite/client" />

declare module "*.png" {
  const src: string;
  export default src;
}

declare module "*.jpg" {
  const src: string;
  export default src;
}

declare module "*.jpeg" {
  const src: string;
  export default src;
}

declare module "*.svg" {
  const src: string;
  export default src;
}

declare module "*.css" {}

declare module "figma:asset/*" {
  const src: string;
  export default src;
}

declare module "cmdk" {
  import * as React from "react";
  export const Command: any;
}

declare module "react-resizable-panels" {
  export const PanelGroup: any;
  export const Panel: any;
  export const PanelResizeHandle: any;
}

declare module "react-hook-form" {
  import * as React from "react";
  export type ControllerProps<TFieldValues = any, TName = any> = any;
  export type FieldPath<TFieldValues = any> = string;
  export type FieldValues = Record<string, any>;
  export const FormProvider: React.ComponentType<any>;
  export const Controller: React.ComponentType<any>;
  export const useFormContext: () => any;
  export const useFormState: (props?: any) => any;
}
