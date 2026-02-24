/**
 * @file compiler/index.ts - 编译器导出
 * @description
 * Vue3 编译器的统一导出入口
 * 
 * 编译流程：
 * 1. parse: 模板 -> AST
 * 2. transform: AST -> 优化后的 AST（本实现简化省略）
 * 3. codegen: AST -> 渲染函数代码
 */

// ==================== Parse 相关 ====================
export {
  parse,
  NodeTypes,
  ElementTypes,
  type RootNode,
  type TemplateChildNode,
  type ElementNode,
  type TextNode,
  type CommentNode,
  type InterpolationNode,
  type SimpleExpressionNode,
  type ExpressionNode,
  type AttributeNode,
  type DirectiveNode,
  type SourceLocation,
  type Position,
} from './parse';

// ==================== Codegen 相关 ====================
export {
  generate,
  compile,
  helperNameMap,
  type CodegenResult,
} from './codegen';
