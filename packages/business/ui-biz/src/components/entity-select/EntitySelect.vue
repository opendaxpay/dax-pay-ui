<script lang="ts" setup>
  import type { EntitySelectOption } from './types';

  import { computed } from 'vue';

  import { EntityOption } from '../entity-option';

  /**
   * 主数据下拉(轻量展示层封装)
   *
   * 业务侧仍按「名称 (编号)」拼接 label(本地搜索依赖它), 另补结构化 name/no/tag;
   * 下拉项与选中态统一走 [EntityOption] 的「左名称 + 右编号 + 可选灰签」展示语言,
   * 弹层宽度对齐 MerchantSelect(不跟随选择器宽度, 最小 460px 收纳双列)。
   */
  defineOptions({ name: 'EntitySelect' });

  const props = withDefaults(
    defineProps<{
      /** 可清空 */
      allowClear?: boolean;
      /** 是否禁用 */
      disabled?: boolean;
      /** 自定义本地搜索过滤(透传 a-select, 缺省按 optionFilterProp 匹配) */
      filterOption?: (input: string, option: any) => boolean;
      /** 多选模式(保持默认 tag 渲染) */
      multiple?: boolean;
      /** 本地搜索匹配字段(选项对象上的键名) */
      optionFilterProp?: string;
      /** 下拉选项(label 用于搜索, name/no/tag 用于双列展示) */
      options?: EntitySelectOption[];
      /** 输入框占位文案 */
      placeholder?: string;
      /** 可搜索 */
      showSearch?: boolean;
    }>(),
    {
      options: () => [],
      multiple: false,
      allowClear: true,
      showSearch: true,
      disabled: false,
      placeholder: undefined,
      filterOption: undefined,
      optionFilterProp: 'label',
    },
  );

  const emit = defineEmits<{
    change: [value: any, option?: any];
  }>();

  // 绑定值: 单选为 string, 多选为 string[]; 模型用 any 承接, 避免各页 v-model 目标类型
  // (string / string[]) 与联合类型模型在 vue-tsc 下互不兼容
  const modelValue = defineModel<any>('value');

  /**
   * 选项视图
   *
   * antdv-next 的 optionRender 插槽参数是扁平项 { label, value, data: 原始选项 },
   * 结构化字段挂在 data 上, 这里兼容扁平项与原始选项两种形态。
   */
  function optionView(option: any): EntitySelectOption | undefined {
    const raw = option?.data ?? option;
    return raw?.value === undefined ? undefined : (raw as EntitySelectOption);
  }

  /** 单选选中态选项(多选保持默认 tag 渲染, 不做结构化回显) */
  const selectedOption = computed(() => {
    if (props.multiple) {
      return undefined;
    }
    const value = modelValue.value;
    if (typeof value !== 'string' || !value) {
      return undefined;
    }
    return props.options.find((option) => option.value === value);
  });

  /** change 原样透出(value 驱动级联的页面依赖它) */
  function handleChange(value: any, option?: any) {
    emit('change', value, option);
  }
</script>

<template>
  <a-select
    v-model:value="modelValue"
    :allow-clear="allowClear"
    :disabled="disabled"
    :filter-option="filterOption"
    :mode="multiple ? 'multiple' : undefined"
    :option-filter-prop="optionFilterProp"
    :options="options"
    :placeholder="placeholder"
    :popup-match-select-width="false"
    :show-search="showSearch"
    :styles="{ popup: { root: { maxWidth: 'calc(100vw - 32px)', minWidth: '460px' } } }"
    @change="handleChange"
  >
    <template #optionRender="{ option }">
      <EntityOption
        v-if="optionView(option)"
        :name="optionView(option)!.name ?? optionView(option)!.label"
        :no="optionView(option)!.no"
        :tag="optionView(option)!.tag"
      />
      <span v-else class="entity-select__plain">{{ option.label }}</span>
    </template>
    <template #labelRender="{ label, value }">
      <EntityOption
        v-if="selectedOption"
        :name="selectedOption.name ?? selectedOption.label"
        :no="selectedOption.no"
        :tag="selectedOption.tag"
        inline
      />
      <span v-else-if="label" class="entity-select__label">{{ label }}</span>
      <span v-else-if="typeof value === 'string' && value" class="entity-select__label">{{ value }}</span>
    </template>
  </a-select>
</template>

<style scoped>
  .entity-select__plain {
    font-size: 13.5px;
    color: hsl(var(--foreground));
  }

  .entity-select__label {
    overflow: hidden;
    font-size: 13px;
    color: hsl(var(--foreground));
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
