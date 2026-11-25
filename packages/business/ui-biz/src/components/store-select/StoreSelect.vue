<script lang="ts" setup>
  import type { StoreOptionItem, StoreOptionLoader } from './types';

  import { computed, h, type VNode } from 'vue';

  import { $t } from '@vben/locales';

  import { useRemoteOptions } from '../../hooks/useRemoteOptions';
  import { EntityOption } from '../entity-option';

  defineOptions({ name: 'StoreSelect' });

  const props = withDefaults(
    defineProps<{
      /** 是否禁用 */
      disabled?: boolean;
      /** 额外静态选项(如「未绑定门店」哨兵), 不参与远程搜索 */
      extraOptions?: Array<{ label: string; value: string }>;
      /** 是否包含停用门店, 默认 false(表单安全); 查询场景显式传 true */
      includeDisabled?: boolean;
      /** 数据加载器(由各端注入接口路径与权限口径) */
      loader: StoreOptionLoader;
      /** 归属商户过滤(空=跨商户搜索) */
      mchNo?: string;
      /** 输入框占位文案(空则使用组件内置词条) */
      placeholder?: string;
    }>(),
    {
      disabled: false,
      extraOptions: () => [],
      includeDisabled: false,
      mchNo: undefined,
      placeholder: '',
    },
  );

  const emit = defineEmits<{
    change: [item?: StoreOptionItem];
  }>();

  const modelValue = defineModel<string | undefined>();

  const { emptyTextKey, handleOpenChange, handleSearch, items, loading, pageSize, selected, total } =
    useRemoteOptions<StoreOptionItem>({
      baseQuery: () => ({ includeDisabled: props.includeDisabled, mchNo: props.mchNo }),
      dependency: () => props.mchNo,
      entityKey: 'store',
      fallback: (value) => ({ storeNo: value }),
      isStaticValue: (value) => props.extraOptions.some((option) => option.value === value),
      keepSelected: (item, next) => !next || !item.mchNo || item.mchNo === next,
      loader: props.loader,
      modelValue,
      onClear: () => emit('change', undefined),
      // 回显必须能查到停用门店, 否则已选停用门店会显示裸编号
      resolveQuery: (value) => ({ includeDisabled: true, keyword: value }),
      valueOf: (item) => item.storeNo,
    });

  const selectedExtra = computed(() => props.extraOptions.find((option) => option.value === modelValue.value));

  /** 输入框占位文案(未显式传入时走词条) */
  const placeholderText = computed(() => props.placeholder || $t('components.query.storeSearchPlaceholder'));

  /** 下拉底栏: 展示匹配总数, 超过单页条数时提示只显示前 N 条 */
  function renderPopup(menu: VNode) {
    return h('div', [
      menu,
      total.value > 0
        ? h(
            'div',
            { class: 'store-total' },
            total.value > pageSize
              ? $t('components.query.totalCountLimited', { total: total.value, limit: pageSize })
              : $t('components.query.totalCount', { total: total.value }),
          )
        : null,
    ]);
  }

  const options = computed(() => [
    ...props.extraOptions.map((option) => ({
      label: option.label,
      value: option.value,
      data: undefined as StoreOptionItem | undefined,
    })),
    ...items.value.map((item) => ({
      label: item.storeName || item.storeNo,
      value: item.storeNo,
      data: item,
    })),
  ]);

  /** 门店标签: 停用优先; 跨商户搜索时用商户号区分同名门店 */
  function optionTag(item?: StoreOptionItem) {
    if (!item) {
      return undefined;
    }
    if (item.status === 'disabled') {
      return $t('components.query.entityDisabled');
    }
    if (!props.mchNo && item.mchNo) {
      return item.mchNo;
    }
    return undefined;
  }

  function handleChange(value: unknown) {
    const storeNo = typeof value === 'string' && value ? value : undefined;
    if (!storeNo) {
      selected.value = undefined;
      modelValue.value = undefined;
      emit('change', undefined);
      return;
    }
    if (props.extraOptions.some((option) => option.value === storeNo)) {
      selected.value = undefined;
      modelValue.value = storeNo;
      emit('change', undefined);
      return;
    }
    const item = items.value.find((option) => option.storeNo === storeNo) ?? selected.value;
    selected.value = item;
    modelValue.value = storeNo;
    emit('change', item);
  }

  /**
   * 下拉项视图(extraOptions 的 data 为空, 走纯文本)
   *
   * antdv-next 的 optionRender 插槽参数是扁平选项 { label, value, data: 原始选项 },
   * 门店数据在 option.data.data, 这里兼容扁平项与原始选项两种形态。
   */
  function optionView(option: any) {
    const raw = option?.data;
    const item = (raw?.data ?? raw) as StoreOptionItem | undefined;
    if (!item?.storeNo) {
      return undefined;
    }
    return {
      storeName: item.storeName || item.storeNo,
      storeNo: item.storeNo,
      tag: optionTag(item),
    };
  }
</script>

<template>
  <a-select
    :value="modelValue"
    :disabled="disabled"
    :filter-option="false"
    :loading="loading"
    :options="options"
    :placeholder="placeholderText"
    :popup-match-select-width="false"
    :popup-render="renderPopup"
    :styles="{ popup: { root: { maxWidth: 'calc(100vw - 32px)', minWidth: '460px' } } }"
    allow-clear
    show-search
    @change="handleChange"
    @dropdown-visible-change="handleOpenChange"
    @search="handleSearch"
  >
    <!-- 下拉项: 门店名称 + 停用标记 + 门店号 -->
    <template #optionRender="{ option }">
      <EntityOption
        v-if="optionView(option)"
        :name="optionView(option)!.storeName"
        :tag="optionView(option)!.tag"
        :no="optionView(option)!.storeNo"
      />
      <div v-else class="store-option--plain">{{ option.label }}</div>
    </template>
    <template #labelRender>
      <EntityOption
        v-if="selected"
        :name="selected.storeName || selected.storeNo"
        :tag="optionTag(selected)"
        :no="selected.storeNo"
        inline
      />
      <span v-else-if="selectedExtra" class="store-label__name">{{ selectedExtra.label }}</span>
      <span v-else-if="modelValue" class="store-label__no">{{ modelValue }}</span>
    </template>
    <template #notFoundContent>
      <div class="store-empty">{{ $t(emptyTextKey) }}</div>
    </template>
  </a-select>
</template>

<style scoped>
  .store-option--plain {
    font-size: 13.5px;
    color: hsl(var(--foreground));
  }

  .store-label__name {
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 13px;
    color: hsl(var(--foreground));
    white-space: nowrap;
  }

  .store-label__no {
    flex: none;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: hsl(var(--muted-foreground));
    white-space: nowrap;
  }

  .store-total {
    padding: 6px 12px;
    font-size: 12px;
    color: hsl(var(--muted-foreground));
    border-top: 1px solid hsl(var(--border));
  }

  .store-empty {
    padding: 8px 0;
    font-size: 12px;
    color: hsl(var(--muted-foreground));
    text-align: center;
  }
</style>
