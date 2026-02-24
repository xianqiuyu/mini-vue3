/**
 * @file parse.ts - 模板解析器
 * @description
 * 将模板字符串解析为 AST（抽象语法树）。
 * 
 * 解析过程：
 * 1. 逐字符扫描模板
 * 2. 识别不同类型的内容（元素、文本、插值等）
 * 3. 构建树形结构的 AST
 * 
 * AST 节点类型：
 * - Element: 元素节点 <div>
 * - Text: 文本节点
 * - Interpolation: 插值节点 {{ }}
 * - Comment: 注释节点 <!-- -->
 */

// ==================== 类型定义 ====================

/**
 * AST 节点类型枚举
 */
export const NodeTypes = {
  /** 根节点 */
  ROOT: 0,
  /** 元素节点 */
  ELEMENT: 1,
  /** 文本节点 */
  TEXT: 2,
  /** 注释节点 */
  COMMENT: 3,
  /** 简单表达式 */
  SIMPLE_EXPRESSION: 4,
  /** 插值节点 {{ }} */
  INTERPOLATION: 5,
  /** 属性 */
  ATTRIBUTE: 6,
  /** 指令 */
  DIRECTIVE: 7,
  /** 复合表达式 */
  COMPOUND_EXPRESSION: 8,
  /** IF 节点 */
  IF: 9,
  /** IF 分支 */
  IF_BRANCH: 10,
  /** FOR 节点 */
  FOR: 11,
  /** 文本调用（运行时） */
  TEXT_CALL: 12,
  /** VNode 调用 */
  VNODE_CALL: 13,
  /** JS 调用表达式 */
  JS_CALL_EXPRESSION: 14,
  /** JS 对象表达式 */
  JS_OBJECT_EXPRESSION: 15,
  /** JS 属性 */
  JS_PROPERTY: 16,
  /** JS 数组表达式 */
  JS_ARRAY_EXPRESSION: 17,
  /** JS 函数表达式 */
  JS_FUNCTION_EXPRESSION: 18,
  /** JS 条件表达式 */
  JS_CONDITIONAL_EXPRESSION: 19,
} as const;

/**
 * 元素类型枚举
 */
export const ElementTypes = {
  /** 普通元素 */
  ELEMENT: 0,
  /** 组件 */
  COMPONENT: 1,
  /** slot */
  SLOT: 2,
  /** template */
  TEMPLATE: 3,
} as const;

/**
 * AST 基础节点
 */
export interface BaseNode {
  type: number;
  loc: SourceLocation;
}

/**
 * 源代码位置信息
 */
export interface SourceLocation {
  start: Position;
  end: Position;
  source: string;
}

/**
 * 位置
 */
export interface Position {
  offset: number;
  line: number;
  column: number;
}

/**
 * 根节点
 */
export interface RootNode extends BaseNode {
  type: typeof NodeTypes.ROOT;
  children: TemplateChildNode[];
  helpers: Set<symbol>;
  components: string[];
  directives: string[];
  hoists: any[];
  imports: any[];
  cached: number;
  temps: number;
  codegenNode?: any;
}

/**
 * 模板子节点类型
 */
export type TemplateChildNode =
  | ElementNode
  | TextNode
  | CommentNode
  | InterpolationNode
  | CompoundExpressionNode;

/**
 * 元素节点
 */
export interface ElementNode extends BaseNode {
  type: typeof NodeTypes.ELEMENT;
  tag: string;
  tagType: number;
  props: Array<AttributeNode | DirectiveNode>;
  children: TemplateChildNode[];
  isSelfClosing: boolean;
  codegenNode?: any;
}

/**
 * 文本节点
 */
export interface TextNode extends BaseNode {
  type: typeof NodeTypes.TEXT;
  content: string;
}

/**
 * 注释节点
 */
export interface CommentNode extends BaseNode {
  type: typeof NodeTypes.COMMENT;
  content: string;
}

/**
 * 插值节点
 */
export interface InterpolationNode extends BaseNode {
  type: typeof NodeTypes.INTERPOLATION;
  content: ExpressionNode;
}

/**
 * 表达式节点
 */
export interface SimpleExpressionNode extends BaseNode {
  type: typeof NodeTypes.SIMPLE_EXPRESSION;
  content: string;
  isStatic: boolean;
  constType: number;
}

export type ExpressionNode = SimpleExpressionNode | CompoundExpressionNode;

/**
 * 复合表达式节点
 */
export interface CompoundExpressionNode extends BaseNode {
  type: typeof NodeTypes.COMPOUND_EXPRESSION;
  children: (string | symbol | ExpressionNode | InterpolationNode | TextNode)[];
}

/**
 * 属性节点
 */
export interface AttributeNode extends BaseNode {
  type: typeof NodeTypes.ATTRIBUTE;
  name: string;
  value: TextNode | undefined;
}

/**
 * 指令节点
 */
export interface DirectiveNode extends BaseNode {
  type: typeof NodeTypes.DIRECTIVE;
  name: string;
  exp: ExpressionNode | undefined;
  arg: ExpressionNode | undefined;
  modifiers: string[];
}

// ==================== 解析上下文 ====================

/**
 * 解析上下文
 */
interface ParserContext {
  /** 原始模板 */
  source: string;
  /** 当前位置 */
  offset: number;
  /** 当前行 */
  line: number;
  /** 当前列 */
  column: number;
}

/**
 * 创建解析上下文
 */
function createParserContext(content: string): ParserContext {
  return {
    source: content,
    offset: 0,
    line: 1,
    column: 1,
  };
}

// ==================== 核心解析函数 ====================

/**
 * 解析模板
 * 
 * @description
 * 这是解析器的入口函数，将模板字符串解析为 AST。
 * 
 * @example
 * ```ts
 * const template = '<div>{{ msg }}</div>'
 * const ast = parse(template)
 * // ast 结构：
 * // {
 * //   type: NodeTypes.ROOT,
 * //   children: [{
 * //     type: NodeTypes.ELEMENT,
 * //     tag: 'div',
 * //     children: [{
 * //       type: NodeTypes.INTERPOLATION,
 * //       content: { type: NodeTypes.SIMPLE_EXPRESSION, content: 'msg' }
 * //     }]
 * //   }]
 * // }
 * ```
 */
export function parse(content: string): RootNode {
  const context = createParserContext(content);

  // 解析子节点
  const children = parseChildren(context, []);

  // 返回根节点
  return {
    type: NodeTypes.ROOT,
    children,
    helpers: new Set(),
    components: [],
    directives: [],
    hoists: [],
    imports: [],
    cached: 0,
    temps: 0,
    loc: getSelection(context, { offset: 0, line: 1, column: 1 }),
  };
}

/**
 * 解析子节点
 * 
 * @description
 * 递归解析所有子节点，直到遇到结束标签或模板结束
 * 
 * @param context - 解析上下文
 * @param ancestors - 祖先节点栈
 */
function parseChildren(
  context: ParserContext,
  ancestors: ElementNode[]
): TemplateChildNode[] {
  const nodes: TemplateChildNode[] = [];

  while (!isEnd(context, ancestors)) {
    const s = context.source;
    let node: TemplateChildNode | undefined;

    if (s.startsWith('{{')) {
      // 插值表达式 {{ }}
      node = parseInterpolation(context);
    } else if (s[0] === '<') {
      if (s[1] === '!') {
        if (s.startsWith('<!--')) {
          // 注释 <!-- -->
          node = parseComment(context);
        }
      } else if (s[1] === '/') {
        // 结束标签，不处理（在 isEnd 中判断）
        break;
      } else if (/[a-z]/i.test(s[1])) {
        // 元素开始标签
        node = parseElement(context, ancestors);
      }
    }

    // 如果没有匹配到特殊语法，作为文本处理
    if (!node) {
      node = parseText(context);
    }

    if (node) {
      nodes.push(node);
    }
  }

  return nodes;
}

/**
 * 判断是否到达解析终点
 */
function isEnd(context: ParserContext, ancestors: ElementNode[]): boolean {
  const s = context.source;

  // 模板已解析完
  if (!s) {
    return true;
  }

  // 遇到祖先元素的结束标签
  if (s.startsWith('</')) {
    for (let i = ancestors.length - 1; i >= 0; i--) {
      if (startsWithEndTagOpen(s, ancestors[i].tag)) {
        return true;
      }
    }
  }

  return false;
}

/**
 * 判断是否是指定标签的结束标签
 */
function startsWithEndTagOpen(source: string, tag: string): boolean {
  return (
    source.startsWith('</') &&
    source.slice(2, 2 + tag.length).toLowerCase() === tag.toLowerCase() &&
    /[\t\r\n\f />]/.test(source[2 + tag.length] || '>')
  );
}

// ==================== 解析具体节点类型 ====================

/**
 * 解析插值表达式
 * 
 * @description
 * 解析 {{ expression }} 形式的插值
 */
function parseInterpolation(context: ParserContext): InterpolationNode {
  const start = getCursor(context);

  // 跳过 {{
  advanceBy(context, 2);

  // 找到结束的 }}
  const closeIndex = context.source.indexOf('}}');
  if (closeIndex === -1) {
    console.error('Interpolation end not found');
  }

  // 获取表达式内容
  const rawContent = context.source.slice(0, closeIndex);
  const content = rawContent.trim();

  // 跳过内容和 }}
  advanceBy(context, closeIndex + 2);

  return {
    type: NodeTypes.INTERPOLATION,
    content: {
      type: NodeTypes.SIMPLE_EXPRESSION,
      content,
      isStatic: false,
      constType: 0,
      loc: getSelection(context, start),
    },
    loc: getSelection(context, start),
  };
}

/**
 * 解析注释
 */
function parseComment(context: ParserContext): CommentNode {
  const start = getCursor(context);

  // 跳过 <!--
  advanceBy(context, 4);

  // 找到结束的 -->
  const closeIndex = context.source.indexOf('-->');
  const content = context.source.slice(0, closeIndex);

  // 跳过内容和 -->
  advanceBy(context, closeIndex + 3);

  return {
    type: NodeTypes.COMMENT,
    content,
    loc: getSelection(context, start),
  };
}

/**
 * 解析元素
 * 
 * @description
 * 解析元素节点，包括：
 * 1. 解析开始标签
 * 2. 递归解析子节点
 * 3. 解析结束标签
 */
function parseElement(
  context: ParserContext,
  ancestors: ElementNode[]
): ElementNode {
  // 1. 解析开始标签
  const element = parseTag(context, 'start');

  // 自闭合标签不需要解析子节点和结束标签
  if (element.isSelfClosing) {
    return element;
  }

  // 2. 递归解析子节点
  ancestors.push(element);
  element.children = parseChildren(context, ancestors);
  ancestors.pop();

  // 3. 解析结束标签
  if (startsWithEndTagOpen(context.source, element.tag)) {
    parseTag(context, 'end');
  } else {
    console.error(`Missing closing tag for: ${element.tag}`);
  }

  return element;
}

/**
 * 解析标签
 */
function parseTag(
  context: ParserContext,
  type: 'start' | 'end'
): ElementNode {
  const start = getCursor(context);

  // 匹配标签名
  const match = /^<\/?([a-z][^\t\r\n\f />]*)/i.exec(context.source)!;
  const tag = match[1];

  advanceBy(context, match[0].length);
  advanceSpaces(context);

  // 解析属性
  const props = parseAttributes(context);

  // 判断是否自闭合
  const isSelfClosing = context.source.startsWith('/>');

  // 跳过 > 或 />
  advanceBy(context, isSelfClosing ? 2 : 1);

  // 判断是否是组件
  const tagType = isComponent(tag)
    ? ElementTypes.COMPONENT
    : ElementTypes.ELEMENT;

  return {
    type: NodeTypes.ELEMENT,
    tag,
    tagType,
    props,
    children: [],
    isSelfClosing,
    loc: getSelection(context, start),
  };
}

/**
 * 判断是否是组件
 */
function isComponent(tag: string): boolean {
  // 首字母大写认为是组件
  return /^[A-Z]/.test(tag);
}

/**
 * 解析属性列表
 */
function parseAttributes(context: ParserContext): Array<AttributeNode | DirectiveNode> {
  const props: Array<AttributeNode | DirectiveNode> = [];

  while (
    context.source.length > 0 &&
    !context.source.startsWith('>') &&
    !context.source.startsWith('/>')
  ) {
    const attr = parseAttribute(context);
    props.push(attr);
    advanceSpaces(context);
  }

  return props;
}

/**
 * 解析单个属性
 */
function parseAttribute(
  context: ParserContext
): AttributeNode | DirectiveNode {
  const start = getCursor(context);

  // 匹配属性名
  const match = /^[^\t\r\n\f />][^\t\r\n\f />=]*/.exec(context.source)!;
  const name = match[0];

  advanceBy(context, name.length);

  // 解析属性值
  let value: TextNode | undefined;

  if (context.source.startsWith('=')) {
    advanceBy(context, 1);
    advanceSpaces(context);
    value = parseAttributeValue(context);
  }

  // 判断是否是指令
  if (/^(v-|:|@|#)/.test(name)) {
    return parseDirective(name, value, start, context);
  }

  return {
    type: NodeTypes.ATTRIBUTE,
    name,
    value,
    loc: getSelection(context, start),
  };
}

/**
 * 解析属性值
 */
function parseAttributeValue(context: ParserContext): TextNode {
  const start = getCursor(context);

  // 获取引号类型
  const quote = context.source[0];
  const isQuoted = quote === '"' || quote === "'";

  let content: string;

  if (isQuoted) {
    advanceBy(context, 1);
    const endIndex = context.source.indexOf(quote);
    content = context.source.slice(0, endIndex);
    advanceBy(context, endIndex + 1);
  } else {
    // 无引号的值
    const match = /^[^\t\r\n\f >]+/.exec(context.source)!;
    content = match[0];
    advanceBy(context, content.length);
  }

  return {
    type: NodeTypes.TEXT,
    content,
    loc: getSelection(context, start),
  };
}

/**
 * 解析指令
 */
function parseDirective(
  name: string,
  value: TextNode | undefined,
  start: Position,
  context: ParserContext
): DirectiveNode {
  let dirName: string;
  let arg: ExpressionNode | undefined;
  let modifiers: string[] = [];

  if (name.startsWith(':')) {
    // :prop -> v-bind:prop
    dirName = 'bind';
    arg = {
      type: NodeTypes.SIMPLE_EXPRESSION,
      content: name.slice(1),
      isStatic: true,
      constType: 3,
      loc: getSelection(context, start),
    };
  } else if (name.startsWith('@')) {
    // @click -> v-on:click
    dirName = 'on';
    const [argName, ...mods] = name.slice(1).split('.');
    arg = {
      type: NodeTypes.SIMPLE_EXPRESSION,
      content: argName,
      isStatic: true,
      constType: 3,
      loc: getSelection(context, start),
    };
    modifiers = mods;
  } else if (name.startsWith('#')) {
    // #default -> v-slot:default
    dirName = 'slot';
    arg = {
      type: NodeTypes.SIMPLE_EXPRESSION,
      content: name.slice(1),
      isStatic: true,
      constType: 3,
      loc: getSelection(context, start),
    };
  } else {
    // v-xxx
    const [dir, ...rest] = name.slice(2).split(':');
    dirName = dir;
    if (rest.length) {
      const [argName, ...mods] = rest[0].split('.');
      arg = {
        type: NodeTypes.SIMPLE_EXPRESSION,
        content: argName,
        isStatic: true,
        constType: 3,
        loc: getSelection(context, start),
      };
      modifiers = mods;
    }
  }

  return {
    type: NodeTypes.DIRECTIVE,
    name: dirName,
    exp: value
      ? {
          type: NodeTypes.SIMPLE_EXPRESSION,
          content: value.content,
          isStatic: false,
          constType: 0,
          loc: value.loc,
        }
      : undefined,
    arg,
    modifiers,
    loc: getSelection(context, start),
  };
}

/**
 * 解析文本
 */
function parseText(context: ParserContext): TextNode {
  const start = getCursor(context);

  // 找到文本结束位置
  const endTokens = ['<', '{{'];
  let endIndex = context.source.length;

  for (const token of endTokens) {
    const index = context.source.indexOf(token);
    if (index !== -1 && index < endIndex) {
      endIndex = index;
    }
  }

  // 获取文本内容
  const content = context.source.slice(0, endIndex);
  advanceBy(context, endIndex);

  return {
    type: NodeTypes.TEXT,
    content,
    loc: getSelection(context, start),
  };
}

// ==================== 辅助函数 ====================

/**
 * 获取当前位置
 */
function getCursor(context: ParserContext): Position {
  return {
    offset: context.offset,
    line: context.line,
    column: context.column,
  };
}

/**
 * 获取选区
 */
function getSelection(
  context: ParserContext,
  start: Position
): SourceLocation {
  return {
    start,
    end: getCursor(context),
    source: context.source.slice(0, context.offset - start.offset),
  };
}

/**
 * 前进指定字符数
 */
function advanceBy(context: ParserContext, numberOfCharacters: number): void {
  const { source } = context;

  // 更新位置信息
  for (let i = 0; i < numberOfCharacters; i++) {
    if (source[i] === '\n') {
      context.line++;
      context.column = 1;
    } else {
      context.column++;
    }
  }

  context.offset += numberOfCharacters;
  context.source = source.slice(numberOfCharacters);
}

/**
 * 跳过空白字符
 */
function advanceSpaces(context: ParserContext): void {
  const match = /^[\t\r\n\f ]+/.exec(context.source);
  if (match) {
    advanceBy(context, match[0].length);
  }
}
