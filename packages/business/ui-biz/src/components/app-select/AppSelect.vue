<script lang="ts" setup>
  import type { AppOptionItem, AppOptionLoader } from './types';

  import { computed, h, type VNode } from 'vue';

  import { $t } from '@vben/locales';

  import { useRemoteOptions } from '../../hooks/useRemoteOptions';
  import { EntityOption } from '../entity-option';

  defineOptions({ name: 'AppSelect' });

  const props = withDefaults(
    defineProps<{
      /** 是否禁用 */
      disabled?: boolean;
      /** 额外静态选项(如「全部应用」哨兵), 不参与远程搜索 */
      extraOptions?: Array<{ label: string; value: string }>;
      /** 是否包含停用应用, 默认 false(表单安全); 查询场景显式传 true */
      includeDisabled?: boolean;
      /** 数据加载器(由各端注入接口路径与权限口径) */
      loader: AppOptionLoader;
      /** 归属商户过滤(运营端必传, 商户端不传由后端上下文强制) */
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
    change: [item?: AppOptionItem];
  }>();

  const modelValue = defineModel<string | undefined>();

  const { emptyTextKey, handleOpenChange, handleSearch, items, loading, pageSize, selected, total } =
    useRemoteOptions<AppOptionItem>({
      baseQuery: () => ({ includeDisabled: props.includeDisabled, mchNo: props.mchNo }),
      dependency: () => props.mchNo,
      entityKey: 'app',
      fallback: (value) => ({ appId: value, appName: value }),
      isStaticValue: (value) => props.extraOptions.some((option) => option.value === value),
      keepSelected: (item, next) => item.mchNo === next,
      loader: props.loader,
      modelValue,
      onClear: () => emit('change', undefined),
      // 回显必须能查到停用应用, 否则已选停用应用会显示裸编号
      resolveQuery: (value) => ({ includeDisabled: true, keyword: value }),
      valueOf: (item) => item.appId,
    });

  const selectedExtra = computed(() => props.extraOptions.find((option) => option.value === modelValue.value));

  /** 输入框占位文案(未显式传入时走词条) */
  const placeholderText = computed(() => props.placeholder || $t('components.query.appSearchPlaceholder'));

  /** 下拉底栏: 展示匹配总数, 超过单页条数时提示只显示前 N 条 */
  function renderPopup(menu: VNode) {
    return h('div', [
      menu,
      total.value > 0
        ? h(
            'div',
            { class: 'app-total' },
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
      data: undefined as AppOptionItem | undefined,
    })),
    ...items.value.map((item) => ({
      label: item.appName || item.appId,
      value: item.appId,
      data: item,
    })),
  ]);

  /** 应用标签: 停用优先, 其次默认应用 */
  function optionTag(item?: AppOptionItem) {
    if (!item) {
      return undefined;
    }
    if (item.status === 'disabled') {
      return $t('components.query.entityDisabled');
    }
    if (item.defaultApp) {
      return $t('components.query.entityDefault');
    }
    return undefined;
  }

  function handleChange(value: unknown) {
    const appId = typeof value === 'string' && value ? value : undefined;
    if (!appId) {
      selected.value = undefined;
      modelValue.value = undefined;
      emit('change', undefined);
      return;
    }
    if (props.extraOptions.some((option) => option.value === appId)) {
      selected.value = undefined;
      modelValue.value = appId;
      emit('change', undefined);
      return;
    }
    const item = items.value.find((option) => option.appId === appId) ?? selected.value;
    selected.value = item;
    modelValue.value = appId;
    emit('change', item);
  }

  /**
   * 下拉项视图(extraOptions 的 data 为空, 走纯文本)
   *
   * antdv-next 的 optionRender 插槽参数是扁平选项 { label, value, data: 原始选项 },
   * 应用数据在 option.data.data, 这里兼容扁平项与原始选项两种形态。
   */
  function optionView(option: any) {
    const raw = option?.data;
    const item = (raw?.data ?? raw) as AppOptionItem | undefined;
    if (!item?.appId) {
      return undefined;
    }
    return {
      appId: item.appId,
      appName: item.appName || item.appId,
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
    <!-- 下拉项: 应用名称 + 停用/默认标记 + 应用号 -->
    <template #optionRender="{ option }">
      <EntityOption
        v-if="optionView(option)"
        :name="optionView(option)!.appName"
        :tag="optionView(option)!.tag"
        :no="optionView(option)!.appId"
      />
      <div v-else class="app-option--plain">{{ option.label }}</div>
    </template>
    <template #labelRender>
      <EntityOption
        v-if="selected"
        :name="selected.appName || selected.appId"
        :tag="optionTag(selected)"
        :no="selected.appId"
        inline
      />
      <span v-else-if="selectedExtra" class="app-label__name">{{ selectedExtra.label }}</span>
      <span v-else-if="modelValue" class="app-label__no">{{ modelValue }}</span>
    </template>
    <template #notFoundContent>
      <div class="app-empty">{{ $t(emptyTextKey) }}</div>
    </template>
  </a-select>
</template>

<style scoped>
  .app-option--plain {
    font-size: 13.5px;
    color: hsl(var(--foreground));
  }

  .app-label__name {
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 13px;
    color: hsl(var(--foreground));
    white-space: nowrap;
  }

  .app-label__no {
    flex: none;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: hsl(var(--muted-foreground));
    white-space: nowrap;
  }

  .app-total {
    padding: 6px 12px;
    font-size: 12px;
    color: hsl(var(--muted-foreground));
    border-top: 1px solid hsl(var(--border));
  }

  .app-empty {
    padding: 8px 0;
    font-size: 12px;
    color: hsl(var(--muted-foreground));
    text-align: center;
  }
</style>
