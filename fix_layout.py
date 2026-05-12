import sys

with open('components/Layout.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

# Add useState import if not present
if "import { useState }" not in content and "useState" not in content[:200]:
    content = "import { useState } from 'react';\n" + content

# Add ChevronLeft and ChevronRight to lucide-react import
if "ChevronLeft" not in content:
    content = content.replace("Package } from 'lucide-react';", "Package, ChevronLeft, ChevronRight } from 'lucide-react';")

# Add isSidebarCollapsed state
content = content.replace(
    '  const menuItems = [',
    '  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);\n\n  const menuItems = ['
)

# Modify NavigationContent to handle collapsed state
nav_content_old = """  const NavigationContent = () => (
    <nav className="space-y-2">
      {visibleItems.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            onClick={() => onNavigate(item.id)}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors text-left ${
              currentPage === item.id
                ? 'bg-rose-600 text-white shadow-md'
                : 'text-gray-300 hover:bg-neutral-800 hover:text-white'
            }`}
          >
            <Icon className="w-5 h-5 flex-shrink-0" />
            <span className="font-medium tracking-wide truncate">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );"""

nav_content_new = """  const NavigationContent = ({ isMobile = false }) => (
    <nav className="space-y-2 w-full">
      {visibleItems.map((item) => {
        const Icon = item.icon;
        const collapsed = !isMobile && isSidebarCollapsed;
        return (
          <button
            key={item.id}
            title={collapsed ? item.label : undefined}
            onClick={() => onNavigate(item.id)}
            className={`w-full flex items-center ${collapsed ? 'justify-center px-1' : 'justify-start px-4'} gap-3 py-3 rounded-lg transition-all duration-300 ${
              currentPage === item.id
                ? 'bg-rose-600 text-white shadow-md'
                : 'text-gray-300 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            <Icon className="w-5 h-5 flex-shrink-0" />
            {(!collapsed) && (
              <span className="font-medium tracking-wide truncate">{item.label}</span>
            )}
          </button>
        );
      })}
    </nav>
  );"""

content = content.replace(nav_content_old, nav_content_new)

# Modify overall structural classes for fixed layout
# "min-h-screen bg-gray-50 flex flex-col" -> "h-screen bg-gray-50 flex flex-col overflow-hidden"
content = content.replace('min-h-screen bg-gray-50 flex flex-col', 'h-screen bg-gray-50 flex flex-col overflow-hidden')

# update NavigationContent calls
content = content.replace('<NavigationContent />', '<NavigationContent isMobile={true} />', 1) # first call is in Mobile Sheet
content = content.replace('<NavigationContent />', '<NavigationContent isMobile={false} />') # subsequent calls Desktop

# "flex flex-1" -> "flex flex-1 overflow-hidden"
content = content.replace('<div className="flex flex-1">', '<div className="flex flex-1 overflow-hidden">')

# Modify Desktop Sidebar definition
sidebar_old = """        <aside className="hidden xl:flex flex-col w-[280px] bg-zinc-900 border-r border-zinc-800 p-5 shadow-[4px_0_24px_rgba(0,0,0,0.2)] z-30">
          <div className="mb-8 pt-2">
            <p className="text-xs font-semibold text-neutral-500 uppercase tracking-widest mb-4 px-2">Navigation</p>
            <NavigationContent isMobile={false} />
          </div>
        </aside>"""

sidebar_new = """        <aside className={`hidden xl:flex flex-col bg-zinc-900 border-r border-zinc-800 ${isSidebarCollapsed ? 'w-20 px-2' : 'w-[280px] px-5'} py-5 shadow-[4px_0_24px_rgba(0,0,0,0.2)] z-30 transition-all duration-300 flex-shrink-0 relative`}>
          <button 
            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            className="absolute -right-3 top-6 bg-zinc-800 text-gray-300 hover:text-white rounded-full p-1 border border-zinc-700 shadow-md z-40 transition-colors"
          >
            {isSidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          
          <div className="flex flex-col flex-1 overflow-y-auto overflow-x-hidden no-scrollbar pb-8">
            <div className={`mb-8 pt-2 ${isSidebarCollapsed ? 'items-center' : ''}`}>
              {!isSidebarCollapsed && (
                <p className="text-xs font-semibold text-neutral-500 uppercase tracking-widest mb-4 px-2">Navigation</p>
              )}
              <NavigationContent isMobile={false} />
            </div>
          </div>
        </aside>"""

content = content.replace(sidebar_old, sidebar_new)

# Modify Desktop Main Body
main_old = """        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-x-hidden">"""
main_new = """        <main className="flex-1 overflow-y-auto bg-gray-50 p-4 sm:p-6 lg:p-8">"""
content = content.replace(main_old, main_new)


with open('components/Layout.tsx', 'w', encoding='utf-8') as f:
    f.write(content)
