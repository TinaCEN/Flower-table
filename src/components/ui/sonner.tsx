import { Toaster as Sonner, type ToasterProps } from "sonner"

const Toaster = (props: ToasterProps) => (
  <Sonner
    theme="light"
    className="toaster group"
    style={
      {
        "--normal-bg": "#fbf6ec",
        "--normal-text": "#6d2e40",
        "--normal-border": "#c4a36a",
        "--border-radius": "1.2rem",
      } as React.CSSProperties
    }
    {...props}
  />
)

export { Toaster }
