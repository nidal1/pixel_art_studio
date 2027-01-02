"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FilmIcon,
  FrameIcon,
  LayoutGridIcon,
  PaletteIcon,
  ScissorsIcon,
  SettingsIcon,
  SparklesIcon,
  type LucideIcon,
} from "lucide-react";

import { PixelSprite } from "@/components/pixel-sprite";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { siteConfig } from "@/lib/config";

type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  badge?: string;
};

/** Dashboard routes. Keep in sync with `app/(dashboard)/dashboard/*`. */
const NAV_MAIN: NavItem[] = [
  { title: "Overview", href: "/dashboard", icon: LayoutGridIcon },
  { title: "Canvas", href: "/dashboard/canvas", icon: FrameIcon, badge: "NEW" },
  {
    title: "Split & Rigging",
    href: "/dashboard/split",
    icon: ScissorsIcon,
  },
  { title: "Animate", href: "/dashboard/animate", icon: FilmIcon },
  { title: "Palettes", href: "/dashboard/palettes", icon: PaletteIcon },
  { title: "Gallery", href: "/dashboard/gallery", icon: SparklesIcon },
];

const NAV_FOOTER: NavItem[] = [
  { title: "Settings", href: "/dashboard/settings", icon: SettingsIcon },
];

export function AppSidebar() {
  const pathname = usePathname();

  const renderItem = (item: NavItem) => (
    <SidebarMenuItem key={item.href}>
      <SidebarMenuButton asChild isActive={pathname === item.href}>
        <Link href={item.href}>
          <item.icon />
          <span>{item.title}</span>
        </Link>
      </SidebarMenuButton>
      {item.badge ? <SidebarMenuBadge>{item.badge}</SidebarMenuBadge> : null}
    </SidebarMenuItem>
  );

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              size="lg"
              className="group-data-[collapsible=icon]:p-0!"
            >
              <Link href="/dashboard">
                <div className="flex size-8 items-center justify-center border border-border bg-background">
                  <PixelSprite size={2} className="text-primary" />
                </div>
                <div className="grid leading-tight">
                  <span className="font-pixel text-[10px]">PIXEL</span>
                  <span className="text-xs text-muted-foreground">
                    ART STUDIO
                  </span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Studio</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>{NAV_MAIN.map(renderItem)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>{NAV_FOOTER.map(renderItem)}</SidebarMenu>
        <div className="px-2 pb-1 text-[10px] text-muted-foreground group-data-[collapsible=icon]:hidden">
          <span className="font-pixel text-[8px]">v{siteConfig.version}</span>
          <span className="ml-1">— {siteConfig.status}</span>
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
