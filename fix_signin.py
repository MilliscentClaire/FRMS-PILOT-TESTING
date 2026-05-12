import sys

with open('components/SignIn.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

# Make the right side card centered instead of at the bottom
content = content.replace('justify-end p-12 text-center text-white h-full pb-20 w-full', 'justify-center p-12 text-center text-white h-full w-full')

with open('components/SignIn.tsx', 'w', encoding='utf-8') as f:
    f.write(content)
