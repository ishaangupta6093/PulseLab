import * as React from "react";
import { cn } from "@/lib/utils";

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "outline" | "ghost";
  size?: "default" | "sm" | "icon";
};

export function Button({ className, variant = "default", size = "default", ...props }: ButtonProps) {
  const variants = {
    default: "bg-primary text-white hover:bg-blue-700 shadow-sm",
    outline: "border border-border bg-white text-foreground hover:bg-gray-50",
    ghost: "text-gray-600 hover:bg-gray-100",
  };
  const sizes = { default: "h-9 px-3.5", sm: "h-8 px-3", icon: "h-9 w-9" };
  return <button className={cn("inline-flex items-center justify-center gap-2 rounded-md text-xs font-semibold transition-colors", variants[variant], sizes[size], className)} {...props} />;
}
