<script lang="ts" setup>
  /**
   * 主数据选项统一展示(名称 + 灰签 + 编号)
   *
   * 下拉选项与选中态回显共用同一套展示语言: 「左名称 + 右编号(等宽灰字) + 可选灰签」。
   * - 默认 block 形态: 撑满下拉项宽度, 名称 flex 占满并在超长时省略(悬浮显示完整 title)
   * - inline 形态: 宽高自适应, 用于选中态回显(名称不再撑满, 编号紧随其后)
   * - prefix 插槽: 用于在名称左侧插入图标等识别信息(如通道产品图标), 始终居于最左
   */
  defineOptions({ name: 'EntityOption' });

  withDefaults(
    defineProps<{
      /** 行内模式: true=宽高自适应(选中态回显); 默认 block 撑满宽度 */
      inline?: boolean;
      /** 主文本(超长省略, 悬浮显示完整内容) */
      name?: string;
      /** 右侧编号(等宽数字展示) */
      no?: string;
      /** 可选灰签(置于名称与编号之间, 如「停用」) */
      tag?: string;
    }>(),
    {
      name: undefined,
      no: undefined,
      tag: undefined,
      inline: false,
    },
  );
</script>

<template>
  <span class="entity-option" :class="{ 'entity-option--inline': inline }">
    <span v-if="$slots.prefix" class="entity-option__prefix">
      <slot name="prefix"></slot>
    </span>
    <span v-if="name" class="entity-option__name" :title="name">{{ name }}</span>
    <span v-if="tag" class="entity-option__tag">{{ tag }}</span>
    <span v-if="no" class="entity-option__no">{{ no }}</span>
  </span>
</template>

<style scoped>
  .entity-option {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-width: 0;
  }

  .entity-option--inline {
    display: inline-flex;
    width: auto;
    max-width: 100%;
  }

  .entity-option__prefix {
    display: inline-flex;
    flex: none;
    align-items: center;
  }

  .entity-option__name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    font-size: 13.5px;
    font-weight: 500;
    color: hsl(var(--foreground));
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .entity-option--inline .entity-option__name {
    flex: none;
  }

  .entity-option__tag {
    flex: none;
    height: 18px;
    padding: 0 6px;
    font-size: 11px;
    line-height: 18px;
    color: #6b7280;
    background: #f2f3f5;
    border-radius: 4px;
  }

  .entity-option__no {
    flex: none;
    font-size: 12px;
    color: hsl(var(--muted-foreground));
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
</style>
