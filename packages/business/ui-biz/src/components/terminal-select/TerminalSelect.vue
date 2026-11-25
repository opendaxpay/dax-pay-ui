<script lang="ts" setup>
  import type { TerminalOptionItem, TerminalOptionLoader } from './types';

  import { computed, h, type VNode } from 'vue';

  import { $t } from '@vben/locales';

  import { useRemoteOptions } from '../../hooks/useRemoteOptions';
  import { EntityOption } from '../entity-option';

  defineOptions({ name: 'TerminalSelect' });

  const props = withDefaults(
    defineProps<{
      /** 是否禁用 */
      disabled?: boolean;
      /** 额外静态选项(如「未分配终端」哨兵), 不参与远程搜索 */
      extraOptions?: Array<{ label: string; value: string }>;
      /** 是否包含停用终端, 默认 false(表单安全); 设门店默认终端等场景显式传 true */
      includeDisabled?: boolean;
      /** 数据加载器(由各端注入接口路径与权限口径) */
      loader: TerminalOptionLoader;
      /** 归属商户过滤(运营端必传, 商户端不传由后端上下文强制) */
      mchNo?: string;
      /** 输入框占位文案(空则使用组件内置词条) */
      placeholder?: string;
      /** 外部已持有的当前项(id 口径回显用, 页面通常已有行数据) */
      preset?: TerminalOptionItem;
      /** 归属门店过滤 */
      storeNo?: string;
      /** 仅查未分配门店(true=store_no 为空) */
      storeUnassigned?: boolean;
      /** 值口径: terminalNo=终端号(通道绑定场景) / id=主键(门店默认终端场景) */
      valueKey?: 'id' | 'terminalNo';
    }>(),
    {
      disabled: false,
      extraOptions: () => [],
      includeDisabled: false,
      mchNo: undefined,
      placeholder: '',
      preset: undefined,
      storeNo: undefined,
      storeUnassigned: undefined,
      valueKey: 'terminalNo',
    },
  );

  const emit = defineEmits<{
    change: [item?: TerminalOptionItem];
  }>();

  const modelValue = defineModel<string | undefined>();

  /** 当前值对应的业务号(按 valueKey 取) */
  function valueOf(item: TerminalOptionItem) {
    return props.valueKey === 'id' ? item.id : item.terminalNo;
  }

  const { emptyTextKey, handleOpenChange, handleSearch, items, loading, pageSize, selected, total } =
    useRemoteOptions<TerminalOptionItem>({
      baseQuery: () => ({
        includeDisabled: props.includeDisabled,
        mchNo: props.mchNo,
        storeNo: props.storeNo,
        storeUnassigned: props.storeUnassigned,
      }),
      dependency: () => `${props.mchNo ?? ''}|${props.storeNo ?? ''}`,
      entityKey: 'terminal',
      // id 口径查不到时无法反推终端号, 由页面传入 preset 回显; 裸值兜底不报错
      fallback: (value) => (props.valueKey === 'id' ? { id: value, terminalNo: '' } : { terminalNo: value }),
      isStaticValue: (value) =>
        Boolean(
          props.extraOptions.some((option) => option.value === value) ||
          (props.preset && valueOf(props.preset) === value),
        ),
      keepSelected: (item, next) => {
        const [mchNo = '', storeNo = ''] = String(next).split('|');
        if (mchNo && item.mchNo !== mchNo) {
          return false;
        }
        if (storeNo && item.storeNo !== storeNo) {
          return false;
        }
        return true;
      },
      loader: props.loader,
      modelValue,
      onClear: () => emit('change', undefined),
      // 回显必须能查到停用终端, 否则已绑定/已设默认的停用终端会显示裸编号
      resolveQuery: (value) => ({ includeDisabled: true, keyword: value }),
      valueOf,
    });

  /** 页面已持有的当前项(id 口径回显优先用它, 避免为回显再发一次无效查询) */
  const presetItem = computed(() =>
    props.preset && modelValue.value && valueOf(props.preset) === modelValue.value ? props.preset : undefined,
  );

  const displaySelected = computed(() => presetItem.value ?? selected.value);

  const selectedExtra = computed(() => props.extraOptions.find((option) => option.value === modelValue.value));

  /** 输入框占位文案(未显式传入时走词条) */
  const placeholderText = computed(() => props.placeholder || $t('components.query.terminalSearchPlaceholder'));

  /** 下拉底栏: 展示匹配总数, 超过单页条数时提示只显示前 N 条 */
  function renderPopup(menu: VNode) {
    return h('div', [
      menu,
      total.value > 0
        ? h(
            'div',
            { class: 'terminal-total' },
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
      data: undefined as TerminalOptionItem | undefined,
    })),
    ...items.value.map((item) => ({
      label: item.name ? `${item.name}（${item.terminalNo}）` : item.terminalNo,
      value: valueOf(item) ?? item.terminalNo,
      data: item,
    })),
  ]);

  /** 终端标签: 停用优先, 其次门店默认终端 */
  function optionTag(item?: TerminalOptionItem) {
    if (!item) {
      return undefined;
    }
    if (item.enable === false) {
      return $t('components.query.entityDisabled');
    }
    if (item.defaultTerminal) {
      return $t('components.query.entityDefault');
    }
    return undefined;
  }

  function handleChange(value: unknown) {
    const next = typeof value === 'string' && value ? value : undefined;
    if (!next) {
      selected.value = undefined;
      modelValue.value = undefined;
      emit('change', undefined);
      return;
    }
    if (props.preset && valueOf(props.preset) === next) {
      selected.value = undefined;
      modelValue.value = next;
      emit('change', props.preset);
      return;
    }
    if (props.extraOptions.some((option) => option.value === next)) {
      selected.value = undefined;
      modelValue.value = next;
      emit('change', undefined);
      return;
    }
    const item = items.value.find((option) => valueOf(option) === next) ?? displaySelected.value;
    selected.value = item;
    modelValue.value = next;
    emit('change', item);
  }

  /**
   * 下拉项视图(extraOptions 的 data 为空, 走纯文本)
   *
   * antdv-next 的 optionRender 插槽参数是扁平选项 { label, value, data: 原始选项 },
   * 终端数据在 option.data.data, 这里兼容扁平项与原始选项两种形态。
   */
  function optionView(option: any) {
    const raw = option?.data;
    const item = (raw?.data ?? raw) as TerminalOptionItem | undefined;
    if (!item?.terminalNo) {
      return undefined;
    }
    return {
      name: item.name || item.terminalNo,
      tag: optionTag(item),
      terminalNo: item.terminalNo,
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
    <!-- 下拉项: 终端名称 + 停用/默认标记 + 终端号 -->
    <template #optionRender="{ option }">
      <EntityOption
        v-if="optionView(option)"
        :name="optionView(option)!.name"
        :tag="optionView(option)!.tag"
        :no="optionView(option)!.terminalNo"
      />
      <div v-else class="terminal-option--plain">{{ option.label }}</div>
    </template>
    <template #labelRender>
      <EntityOption
        v-if="displaySelected"
        :name="displaySelected.name || displaySelected.terminalNo"
        :tag="optionTag(displaySelected)"
        :no="displaySelected.terminalNo"
        inline
      />
      <span v-else-if="selectedExtra" class="terminal-label__name">{{ selectedExtra.label }}</span>
      <span v-else-if="modelValue" class="terminal-label__no">{{ modelValue }}</span>
    </template>
    <template #notFoundContent>
      <div class="terminal-empty">{{ $t(emptyTextKey) }}</div>
    </template>
  </a-select>
</template>

<style scoped>
  .terminal-option--plain {
    font-size: 13.5px;
    color: hsl(var(--foreground));
  }

  .terminal-label__name {
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 13px;
    color: hsl(var(--foreground));
    white-space: nowrap;
  }

  .terminal-label__no {
    flex: none;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: hsl(var(--muted-foreground));
    white-space: nowrap;
  }

  .terminal-total {
    padding: 6px 12px;
    font-size: 12px;
    color: hsl(var(--muted-foreground));
    border-top: 1px solid hsl(var(--border));
  }

  .terminal-empty {
    padding: 8px 0;
    font-size: 12px;
    color: hsl(var(--muted-foreground));
    text-align: center;
  }
</style>
