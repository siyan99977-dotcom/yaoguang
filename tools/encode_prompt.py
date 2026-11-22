#!/usr/bin/env python3
"""把内置提示词编码成 Kotlin 加密常量，避免反编译后直接看到明文。

用法:
    python3 tools/encode_prompt.py "提示词内容"
    python3 tools/encode_prompt.py --file prompt.txt

输出可直接替换 app/src/main/java/.../SystemPrompt.kt 里的 data 部分。
"""
import sys
import secrets

def main():
    args = sys.argv[1:]
    name = 'CORE'
    if '--name' in args:
        index = args.index('--name')
        name = args[index + 1]
        del args[index:index + 2]
    sys.argv = [sys.argv[0]] + args
    if len(args) < 1:
        print(__doc__)
        sys.exit(1)
    if sys.argv[1] == '--file':
        text = open(sys.argv[2], encoding='utf-8').read().strip()
    else:
        text = sys.argv[1]
    if not text:
        print('提示词为空')
        sys.exit(1)

    key = [secrets.randbelow(70) + 20 for _ in range(16)]
    raw = text.encode('utf-8')
    cipher = [b ^ key[i % len(key)] for i, b in enumerate(raw)]

    # 拆成三段，变量名与片段顺序打乱，进一步阻碍静态字符串搜索
    third = (len(cipher) + 2) // 3
    parts = [cipher[:third], cipher[third:third * 2], cipher[third * 2:]]

    perm = [0, 1, 2]
    secrets.SystemRandom().shuffle(perm)          # perm[slot] = 该槽位存放的原始片段号
    inverse = [0, 0, 0]
    for slot, segment in enumerate(perm):
        inverse[segment] = slot                   # 解码时按原始片段顺序取槽位

    order = inverse

    def fmt(var_name, values):
        return '        private val %s = intArrayOf(%s)' % (
            var_name, ', '.join(str(v) for v in values))

    print('        // ---- 由 tools/encode_prompt.py 生成，修改提示词请重新生成 ----')
    print(fmt(name + '_KEY', key))
    for slot in range(3):
        print(fmt('%s_PART%d' % (name, slot), parts[perm[slot]]))
    print('        private val %s_ORDER = intArrayOf(%s)' % (name, ', '.join(str(x) for x in order)))

    # 输出解密函数版本，供 SystemPrompt.kt 使用
    print()
    print('    private fun decrypt%s(): String {' % name.lower().capitalize())
    print('        return decryptArrays(%s_KEY, arrayOf(%s_PART0, %s_PART1, %s_PART2), %s_ORDER)' % (name, name, name, name, name))
    print('    }')

if __name__ == '__main__':
    main()
