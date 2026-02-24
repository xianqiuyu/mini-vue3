/**
 * @file codegen.ts - 代码生成器
 * @description
 * 将 AST 转换为可执行的渲染函数代码。
 * 
 * 代码生成的过程：
 * 1. 创建代码生成上下文
 * 2. 遍历 AST 节点
 * 3. 根据节点类型生成对应的代码字符串
 * 
 * 生成的代码结构：
 * ```js
 * const { h, toDisplayString } = Vue
 * return function render(_ctx) {
 *   return h('div', null, toDisplayString(_ctx.msg))
 * }
 * ```
 */

import {
  RootNode,
  NodeTypes,
  TemplateChildNode,
  ElementNode,
  TextNode,
  InterpolationNode,
  CommentNode,
  SimpleExpressionNode,
  DirectiveNode,
} from './parse';

// ==================== 类型定义 ====================

/**
 * 代码生成上下文
 */
interface CodegenContext {
  /** 生成的代码 */
  code: string;
  /** 当前缩进级别 */
  indentLevel: number;
  /** 需要导入的运行时 helper */
  helpers: Set<string>;
  /** 推入代码 */
  push: (code: string) => void;
  /** 增加缩进 */
  indent: () => void;
  /** 减少缩进 */
  deindent: () => void;
  /** 换行 */
  newline: () => void;
}

/**
 * 代码生成结果
 */
export interface CodegenResult {
  code: string;
  ast: RootNode;
}

// ==================== Helper 常量 ====================

/**
 * 运行时 helper 函数名
 */
export const helperNameMap: Record<string, string> = {
  createVNode: 'createVNode',
  createTextVNode: 'createTextVNode',
  createCommentVNode: 'createCommentVNode',
  toDisplayString: 'toDisplayString',
  renderList: 'renderList',
  Fragment: 'Fragment',
  openBlock: 'openBlock',
  createBlock: 'createBlock',
  withDirectives: 'withDirectives',
  resolveComponent: 'resolveComponent',
  resolveDirective: 'resolveDirective',
};

// ==================== 创建上下文 ====================

/**
 * 创建代码生成上下文
 */
function createCodegenContext(): CodegenContext {
  const context: CodegenContext = {
    code: '',
    indentLevel: 0,
    helpers: new Set(),
    push(code: string) {
      context.code += code;
    },
    indent() {
      context.indentLevel++;
      context.newline();
    },
    deindent() {
      context.indentLevel--;
      context.newline();
    },
    newline() {
      context.code += '\n' + '  '.repeat(context.indentLevel);
    },
  };

  return context;
}

// ==================== 核心生成函数 ====================

/**
 * 生成代码
 * 
 * @description
 * 这是代码生成器的入口函数。
 * 将 AST 转换为渲染函数的代码字符串。
 * 
 * @example
 * ```ts
 * const ast = parse('<div>{{ msg }}</div>')
 * const { code } = generate(ast)
 * // code:
 * // const { createVNode: _createVNode, toDisplayString: _toDisplayString } = Vue
 * // return function render(_ctx) {
 * //   return _createVNode("div", null, _toDisplayString(_ctx.msg))
 * // }
 * ```
 */
export function generate(ast: RootNode): CodegenResult {
  const context = createCodegenContext();
  const { push, indent, deindent, newline } = context;

  // 收集需要的 helpers
  collectHelpers(ast, context);

  // 生成 import 语句
  if (context.helpers.size > 0) {
    genImports(context);
    newline();
    newline();
  }

  // 生成渲染函数
  push('return function render(_ctx, _cache) {');
  indent();
  push('return ');

  // 生成子节点
  if (ast.children.length === 0) {
    push('null');
  } else if (ast.children.length === 1) {
    genNode(ast.children[0], context);
  } else {
    // 多个根节点，使用 Fragment
    context.helpers.add('Fragment');
    context.helpers.add('createVNode');
    push('_createVNode(_Fragment, null, [');
    indent();
    genNodeList(ast.children, context);
    deindent();
    push('])');
  }

  deindent();
  push('}');

  return {
    code: context.code,
    ast,
  };
}

/**
 * 收集 AST 中使用的 helpers
 */
function collectHelpers(ast: RootNode, context: CodegenContext): void {
  // 遍历 AST 收集需要的 helpers
  traverseNode(ast, (node) => {
    switch (node.type) {
      case NodeTypes.ELEMENT:
        context.helpers.add('createVNode');
        break;
      case NodeTypes.INTERPOLATION:
        context.helpers.add('toDisplayString');
        break;
      case NodeTypes.TEXT:
        // 文本不需要额外的 helper
        break;
      case NodeTypes.COMMENT:
        context.helpers.add('createCommentVNode');
        break;
    }
  });
}

/**
 * 遍历节点
 */
function traverseNode(
  node: RootNode | TemplateChildNode,
  callback: (node: any) => void
): void {
  callback(node);

  if ('children' in node) {
    for (const child of node.children) {
      traverseNode(child, callback);
    }
  }
}

/**
 * 生成 import 语句
 */
function genImports(context: CodegenContext): void {
  const { push, helpers } = context;

  if (helpers.size === 0) return;

  const imports = Array.from(helpers)
    .map((helper) => `${helperNameMap[helper]}: _${helper}`)
    .join(', ');

  push(`const { ${imports} } = Vue`);
}

// ==================== 节点生成函数 ====================

/**
 * 生成节点代码
 */
function genNode(node: TemplateChildNode, context: CodegenContext): void {
  switch (node.type) {
    case NodeTypes.ELEMENT:
      genElement(node, context);
      break;
    case NodeTypes.TEXT:
      genText(node, context);
      break;
    case NodeTypes.INTERPOLATION:
      genInterpolation(node, context);
      break;
    case NodeTypes.COMMENT:
      genComment(node, context);
      break;
    case NodeTypes.COMPOUND_EXPRESSION:
      genCompoundExpression(node, context);
      break;
    default:
      console.warn(`Unknown node type: ${(node as any).type}`);
  }
}

/**
 * 生成节点列表
 */
function genNodeList(
  nodes: TemplateChildNode[],
  context: CodegenContext
): void {
  for (let i = 0; i < nodes.length; i++) {
    genNode(nodes[i], context);
    if (i < nodes.length - 1) {
      context.push(',');
      context.newline();
    }
  }
}

/**
 * 生成元素节点
 * 
 * @description
 * 生成 createVNode 调用
 * 
 * @example
 * ```ts
 * // <div class="container">hello</div>
 * // 生成：
 * // _createVNode("div", { class: "container" }, "hello")
 * ```
 */
function genElement(node: ElementNode, context: CodegenContext): void {
  const { push, indent, deindent, newline } = context;

  context.helpers.add('createVNode');

  // 开始 createVNode 调用
  push('_createVNode(');

  // 标签名
  push(`"${node.tag}"`);

  // 属性
  push(', ');
  if (node.props.length > 0) {
    genProps(node.props, context);
  } else {
    push('null');
  }

  // 子节点
  push(', ');
  if (node.children.length > 0) {
    if (node.children.length === 1 && node.children[0].type === NodeTypes.TEXT) {
      // 单个文本子节点，直接作为字符串
      genText(node.children[0] as TextNode, context);
    } else if (node.children.length === 1 && node.children[0].type === NodeTypes.INTERPOLATION) {
      // 单个插值，使用 toDisplayString
      genInterpolation(node.children[0] as InterpolationNode, context);
    } else {
      // 多个子节点，使用数组
      push('[');
      indent();
      genNodeList(node.children, context);
      deindent();
      push(']');
    }
  } else {
    push('null');
  }

  push(')');
}

/**
 * 生成属性
 */
function genProps(
  props: Array<any>,
  context: CodegenContext
): void {
  const { push } = context;

  push('{ ');

  for (let i = 0; i < props.length; i++) {
    const prop = props[i];

    if (prop.type === NodeTypes.ATTRIBUTE) {
      // 普通属性
      push(`"${prop.name}": `);
      if (prop.value) {
        push(`"${prop.value.content}"`);
      } else {
        push('true');
      }
    } else if (prop.type === NodeTypes.DIRECTIVE) {
      // 指令
      genDirective(prop, context);
    }

    if (i < props.length - 1) {
      push(', ');
    }
  }

  push(' }');
}

/**
 * 生成指令
 */
function genDirective(dir: DirectiveNode, context: CodegenContext): void {
  const { push } = context;

  if (dir.name === 'bind') {
    // v-bind
    if (dir.arg && dir.arg.type === NodeTypes.SIMPLE_EXPRESSION) {
      push(`"${dir.arg.content}": `);
      if (dir.exp) {
        push(`_ctx.${dir.exp.content}`);
      } else {
        push('true');
      }
    }
  } else if (dir.name === 'on') {
    // v-on
    if (dir.arg && dir.arg.type === NodeTypes.SIMPLE_EXPRESSION) {
      const eventName = `on${capitalize(dir.arg.content)}`;
      push(`"${eventName}": `);
      if (dir.exp) {
        // 处理方法引用 vs 内联表达式
        const expContent = dir.exp.content;
        if (/^\w+$/.test(expContent)) {
          // 简单的方法引用: @click="handleClick"
          push(`_ctx.${expContent}`);
        } else {
          // 内联表达式: @click="count++"
          push(`($event) => { ${expContent} }`);
        }
      }
    }
  } else if (dir.name === 'model') {
    // v-model
    if (dir.exp) {
      push(`"modelValue": _ctx.${dir.exp.content}, `);
      push(`"onUpdate:modelValue": ($event) => { _ctx.${dir.exp.content} = $event }`);
    }
  }
}

/**
 * 生成文本节点
 */
function genText(node: TextNode, context: CodegenContext): void {
  context.push(`"${escapeString(node.content)}"`);
}

/**
 * 生成插值节点
 */
function genInterpolation(
  node: InterpolationNode,
  context: CodegenContext
): void {
  const { push } = context;

  context.helpers.add('toDisplayString');
  push('_toDisplayString(');
  
  if (node.content.type === NodeTypes.SIMPLE_EXPRESSION) {
    push(`_ctx.${node.content.content}`);
  }
  
  push(')');
}

/**
 * 生成注释节点
 */
function genComment(node: CommentNode, context: CodegenContext): void {
  const { push } = context;

  context.helpers.add('createCommentVNode');
  push(`_createCommentVNode("${escapeString(node.content)}")`);
}

/**
 * 生成复合表达式
 */
function genCompoundExpression(
  node: any,
  context: CodegenContext
): void {
  const { push } = context;

  for (const child of node.children) {
    if (typeof child === 'string') {
      push(child);
    } else {
      genNode(child, context);
    }
  }
}

// ==================== 辅助函数 ====================

/**
 * 首字母大写
 */
function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * 转义字符串
 */
function escapeString(str: string): string {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
}

// ==================== 编译入口 ====================

/**
 * 编译模板
 * 
 * @description
 * 这是编译器的入口，将模板编译为渲染函数。
 * 
 * @example
 * ```ts
 * const template = '<div>{{ msg }}</div>'
 * const { code } = compile(template)
 * 
 * // 使用生成的代码
 * const render = new Function('Vue', code)(Vue)
 * ```
 */
export function compile(template: string): CodegenResult {
  // 1. 解析模板为 AST
  const { parse } = require('./parse');
  const ast = parse(template);

  // 2. 转换 AST（可选，这里简化省略）
  // transform(ast)

  // 3. 生成代码
  return generate(ast);
}
