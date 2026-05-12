import sys

with open('components/Layout.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

new_content = content.replace('bg-[#0f0f11]', 'bg-zinc-900')
new_content = new_content.replace('bg-[#C41E3A]', 'bg-rose-600')
new_content = new_content.replace('text-[#C41E3A]', 'text-rose-500')
new_content = new_content.replace('hover:text-[#C41E3A]', 'hover:text-rose-400')
new_content = new_content.replace('border-neutral-800', 'border-zinc-800')

# Fix span truncate in NavigationContent
span_target = '<span className="font-medium tracking-wide">{item.label}</span>'
span_replacement = '<span className="font-medium tracking-wide truncate">{item.label}</span>'
new_content = new_content.replace(span_target, span_replacement)

# Ensure 'Equipment Inventory' fits well by widening to w-[280px] instead of w-64
new_content = new_content.replace('w-64', 'w-[280px]')

with open('components/Layout.tsx', 'w', encoding='utf-8') as f:
    f.write(new_content)
