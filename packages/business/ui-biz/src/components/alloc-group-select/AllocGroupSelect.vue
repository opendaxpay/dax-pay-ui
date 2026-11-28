<script lang="ts" setup>
  import type { AllocGroupOptionItem, AllocGroupOptionLoader } from './types';

  import { computed, h, ref, type VNode, watch } from 'vue';

  import { $t } from '@vben/locales';

  import { useDebounceFn } from '@vueuse/core';

  import { EntityOption } from '../entity-option';

  defineOptions({ name: 'AllocGroupSelect' });

  /**
   * 分账组选择器(只列同一通道商户下的分账组)
   *
   * 接口与权限口径由各端 loader 注入; 选中后由调用方按组号读取成员做比例预览,
   * 提交分账时只传组号, 成员与金额由后端按组内比例计算, 前端不参与拆分。
   */
  const props = withDefaults(
    defineProps<{
      /** 通道商户号(空=不发请求, 分账组不跨通道商户) */
      channelMchNo?: string;
      /** 是否禁用 */
      disabled?: boolean;
      /** 数据加载器(由各端注入接口路径) */
      loader: AllocGroupOptionLoader;
      /** 输入框占位文案(空则使用组件内置词条) */
      placeholder?: string;
    }>(),
    {
      channelMchNo: undefined,
      disabled: false,
      placeholder: '',
    },
  );

  const emit = defineEmits<{
    change: [item?: AllocGroupOptionItem];
  }>();

  const modelValue = defineModel<string | undefined>();

  /** 单次加载条数上限(下拉底栏「仅显示前 N 条」用) */
  const PAGE_SIZE = 20;

  const items = ref<AllocGroupOptionItem[]>([]);
  const total = ref(0);
  const loading = ref(false);
  const loadError = ref<'denied' | 'failed' | null>(null);
  /** 已选分账组(用于收起态回显, 不依赖当前搜索结果) */
  const selected = ref<AllocGroupOptionItem>();

  let requestSeq = 0;
  let resolveSeq = 0;

  /** 输入框占位文案(未显式传入时走词条) */
  const placeholderText = computed(
    () => props.placeholder || $t('payment.allocGroup.select.groupPlaceholder'),
  );

  /** 空态文案: 加载中/权限不足/加载失败/无匹配分开提示 */
  const emptyText = computed(() => {
    if (loading.value) {
      return $t('payment.allocGroup.select.groupLoading');
    }
    if (loadError.value === 'denied') {
      return $t('payment.allocGroup.select.groupNoPermission');
    }
    if (loadError.value === 'failed') {
      return $t('payment.allocGroup.select.groupLoadFailed');
    }
    return $t('payment.allocGroup.select.groupNotFound');
  });

  /** 选项主文案: 组名称优先, 其次组号 */
  function optionName(item?: AllocGroupOptionItem): string {
    return item?.name || item?.groupNo || item?.id || '-';
  }

  /** 权限不足(HTTP 403 或业务码 10403)与普通加载失败区分 */
  function isForbiddenError(error: any) {
    const status = error?.response?.status ?? error?.status;
    const code = error?.response?.data?.code ?? error?.data?.code ?? error?.code;
    return status === 403 || String(code) === '403' || String(code) === '10403';
  }

  /** 远程搜索(300ms 防抖 + 请求序号防竞态) */
  async function load(keyword: string) {
    // 分账组不跨通道商户: 无通道商户号时不发请求
    if (!props.channelMchNo) {
      items.value = [];
      total.value = 0;
      loadError.value = null;
      return;
    }
    const seq = ++requestSeq;
    loading.value = true;
    loadError.value = null;
    try {
      const result = await props.loader({
        channelMchNo: props.channelMchNo,
        keyword: keyword || undefined,
        limit: PAGE_SIZE,
      });
      if (seq !== requestSeq) {
        return;
      }
      // 后端 options 端点返回命中集合(不分页), 前端按单页上限截取并保留总数用于底栏提示
      const records = result.records ?? [];
      items.value = records.slice(0, PAGE_SIZE);
      total.value = records.length;
    } catch (error: any) {
      if (seq !== requestSeq) {
        return;
      }
      items.value = [];
      total.value = 0;
      loadError.value = isForbiddenError(error) ? 'denied' : 'failed';
    } finally {
      if (seq === requestSeq) {
        loading.value = false;
      }
    }
  }

  const debouncedLoad = useDebounceFn((keyword: string) => {
    void load(keyword);
  }, 300);

  function handleSearch(keyword: string) {
    debouncedLoad(keyword);
  }

  function handleOpenChange(visible: boolean) {
    if (visible) {
      // 每次打开重新取默认数据, 保证组列表最新
      void load('');
    }
  }

  /** 外部值回显: 按组号精确解析一次, 查不到回落兜底项(不报错) */
  async function resolve(value?: string) {
    if (!value) {
      selected.value = undefined;
      return;
    }
    if (selected.value?.groupNo === value) {
      return;
    }
    if (!props.channelMchNo) {
      selected.value = { groupNo: value };
      return;
    }
    const seq = ++resolveSeq;
    try {
      const result = await props.loader({ channelMchNo: props.channelMchNo, keyword: value, limit: PAGE_SIZE });
      if (seq !== resolveSeq) {
        return;
      }
      selected.value =
        (result.records ?? []).find((item) => item.groupNo === value) ?? { groupNo: value };
    } catch {
      if (seq !== resolveSeq) {
        return;
      }
      selected.value = { groupNo: value };
    }
  }

  // 通道商户变化后旧候选失效, 清空已选避免串组
  watch(
    () => props.channelMchNo,
    () => {
      items.value = [];
      total.value = 0;
      loadError.value = null;
      if (selected.value) {
        selected.value = undefined;
        modelValue.value = undefined;
        emit('change', undefined);
      }
    },
  );

  watch(
    modelValue,
    (value) => {
      void resolve(value);
    },
    { immediate: true },
  );

  function handleChange(value: unknown) {
    const next = typeof value === 'string' && value ? value : undefined;
    if (!next) {
      selected.value = undefined;
      modelValue.value = undefined;
      emit('change', undefined);
      return;
    }
    const item = items.value.find((option) => option.groupNo === next) ?? selected.value;
    selected.value = item;
    modelValue.value = next;
    emit('change', item);
  }

  /** 下拉底栏: 展示匹配总数, 超过单页条数时提示只显示前 N 条 */
  function renderPopup(menu: VNode) {
    return h('div', [
      menu,
      total.value > 0
        ? h(
            'div',
            { class: 'alloc-group-total' },
            total.value > PAGE_SIZE
              ? $t('payment.allocGroup.select.groupTotalLimited', {
                  total: total.value,
                  limit: PAGE_SIZE,
                })
              : $t('payment.allocGroup.select.groupTotal', { total: total.value }),
          )
        : null,
    ]);
  }

  const options = computed(() =>
    items.value.map((item) => ({
      label: optionName(item),
      value: item.groupNo ?? '',
      data: item,
    })),
  );

  /**
   * 下拉项视图
   *
   * antdv-next 的 optionRender 插槽参数是扁平选项 { label, value, data: 原始选项 },
   * 分账组数据在 option.data.data, 这里兼容扁平项与原始选项两种形态。
   */
  function optionView(option: any) {
    const raw = option?.data;
    const item = (raw?.data ?? raw) as AllocGroupOptionItem | undefined;
    if (!item?.groupNo && !item?.name) {
      return undefined;
    }
    return {
      name: optionName(item),
      tag: item.defaultGroup ? $t('payment.allocGroup.tag.defaultGroup') : undefined,
      no: item.groupNo,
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
    :styles="{ popup: { root: { maxWidth: 'calc(100vw - 32px)', minWidth: '420px' } } }"
    allow-clear
    show-search
    @change="handleChange"
    @dropdown-visible-change="handleOpenChange"
    @search="handleSearch"
  >
    <!-- 下拉项: 分账组名称 + 默认组标记 + 组号 -->
    <template #optionRender="{ option }">
      <EntityOption
        v-if="optionView(option)"
        :name="optionView(option)!.name"
        :tag="optionView(option)!.tag"
        :no="optionView(option)!.no"
      />
      <div v-else class="alloc-group-option--plain">{{ option.label }}</div>
    </template>
    <template #labelRender>
      <EntityOption
        v-if="selected"
        :name="optionName(selected)"
        :tag="selected.defaultGroup ? $t('payment.allocGroup.tag.defaultGroup') : undefined"
        :no="selected.groupNo"
        inline
      />
      <span v-else-if="modelValue" class="alloc-group-label__no">{{ modelValue }}</span>
    </template>
    <template #notFoundContent>
      <div class="alloc-group-empty">{{ emptyText }}</div>
    </template>
  </a-select>
</template>

<style scoped>
  .alloc-group-option--plain {
    font-size: 13.5px;
    color: hsl(var(--foreground));
  }

  .alloc-group-label__no {
    flex: none;
    font-size: 12px;
    color: hsl(var(--muted-foreground));
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .alloc-group-total {
    padding: 6px 12px;
    font-size: 12px;
    color: hsl(var(--muted-foreground));
    border-top: 1px solid hsl(var(--border));
  }

  .alloc-group-empty {
    padding: 8px 0;
    font-size: 12px;
    color: hsl(var(--muted-foreground));
    text-align: center;
  }
</style>
