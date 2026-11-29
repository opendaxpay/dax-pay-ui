<script lang="ts" setup>
  import type {
    AllocAutoChannelOption,
    AllocAutoConfigCardEmits,
    AllocAutoConfigCardProps,
    AllocAutoConfigRow,
    AllocAutoGroupOption,
    AllocAutoTaskRecord,
  } from './types';

  import { computed, onMounted, ref, watch } from 'vue';

  import { IconifyIcon } from '@vben/icons';
  import { $t } from '@vben/locales';

  import { productI18nMap } from '../../enums/payment/productEnum';
  import { useActionColumnWidth } from '../../hooks/useActionColumnWidth';
  import { useMessage } from '../../hooks/useMessage';
  import { NameNoCell } from '../name-no-cell';

  defineOptions({ name: 'AllocAutoConfigCard' });

  /**
   * 自动分账配置卡片(受控组件, 内嵌应用工作台「自动分账配置」抽屉等宿主容器)
   *
   * 规则粒度 = 一个「应用 × 通道商户」: 启用后该应用在该通道商户下的分账订单支付成功,
   * 延迟指定时间自动按所选分账组拆分并完结。规则行由宿主经 v-model 传入并在宿主统一保存
   * (saveBatch 按应用全量覆盖); 卡片只负责通道商户/分账组候选加载、弹窗添加、行内编辑、
   * 执行记录抽屉, 编辑态行内控件需「宿主编辑态 + 分账管理权限」双条件解锁, 只读态展示已配置行。
   * 接口路径全部由 adapter 注入, 运营端与商户端复用。
   */
  const props = withDefaults(defineProps<AllocAutoConfigCardProps>(), {
    modelValue: () => [],
    editing: false,
    canManage: false,
    canEdit: false,
    loading: false,
    plain: false,
    mchNo: undefined,
  });

  const emit = defineEmits<AllocAutoConfigCardEmits>();

  /** 编辑态行(在规则行基础上补一个分钟口径的编辑字段, 提交时换算回秒) */
  interface AllocAutoEditRow extends AllocAutoConfigRow {
    /** 延迟分钟(编辑控件用, 不参与规则行提交) */
    delayMinutes?: null | number;
  }

  /** 默认延迟(30 分钟, 与后端 AllocAutoRuleService#DEFAULT_DELAY_SECONDS 一致) */
  const DEFAULT_DELAY_SECONDS = 1800;
  /** 延迟上限(7 天, 与后端 604800 秒同口径) */
  const MAX_DELAY_MINUTES = 10_080;
  /** 可人工重新执行的任务状态(后端二次校验) */
  const RETRYABLE_STATUS = new Set(['failed', 'skipped']);
  /** 任务状态集合(对齐后端 AllocAutoTaskStatusEnum) */
  const TASK_STATUSES = ['pending', 'processing', 'done', 'skipped', 'failed'];

  const { confirm, message } = useMessage();

  // 是否可编辑行内控件(页面编辑态 + 分账管理权限); 只读态展示文本并隐藏添加/删除/重试
  const editable = computed(() => props.editing && props.canManage);

  // 操作列宽度按界面语言补偿(日/韩/泰/越等操作文案更长, 固定宽度会裁掉按钮); 编辑态多一个删除按钮
  const editActionColumnWidth = useActionColumnWidth(200);
  const viewActionColumnWidth = useActionColumnWidth(120);
  const actionColumnWidth = computed(() =>
    editable.value ? editActionColumnWidth.value : viewActionColumnWidth.value,
  );
  const taskActionColumnWidth = useActionColumnWidth(120);

  // 规则行(本地编辑副本; 父级加载完成/保存回读后重新赋值时整体重建)
  const rows = ref<AllocAutoEditRow[]>([]);
  // 上一次由本组件 emit 的数组引用: 父级 v-model 回写同一数组时不重建编辑副本(避免输入中的值被重置)
  let lastEmitted: AllocAutoConfigRow[] | null = null;

  // 可添加的通道商户候选(仅支持分账的产品, 由适配器过滤)
  const channelOptions = ref<AllocAutoChannelOption[]>([]);
  const channelLoading = ref(false);

  // 添加入口弹窗(与分账组添加接收方同构: 按钮打开 + 候选勾选 + 批量入表)
  const pickerVisible = ref(false);
  const pickerKeyword = ref('');
  const pickerSelected = ref<string[]>([]);

  // 分账组候选按通道商户懒加载(只读态不需要)
  const groupOptionsMap = ref<Record<string, AllocAutoGroupOption[]>>({});
  const groupLoadingMap = ref<Record<string, boolean>>({});
  // 加载中请求复用(同通道商户并发触发时等待同一请求, 避免重复调用与首次添加取不到分账组候选)
  const groupRequests = new Map<string, Promise<AllocAutoGroupOption[]>>();

  // 执行记录抽屉(固定 应用 + 通道商户, 抽屉内按状态/交易号收窄)
  const taskDrawerVisible = ref(false);
  const taskLoading = ref(false);
  const taskRetryingId = ref<string>();
  const taskRow = ref<AllocAutoEditRow>();
  const taskTableData = ref<AllocAutoTaskRecord[]>([]);
  const taskQueryForm = ref<{ status?: string; tradeNo?: string }>({});
  const taskPageConfig = ref({
    currentPage: 1,
    pageSize: 10,
    total: 0,
  });

  // 执行记录状态标签颜色映射
  const taskStatusColorMap: Record<string, string> = {
    done: 'green',
    failed: 'red',
    pending: 'gold',
    processing: 'blue',
    skipped: 'default',
  };

  /** 执行记录状态筛选选项(随界面语言变化) */
  const taskStatusOptions = computed(() =>
    TASK_STATUSES.map((status) => ({
      label: $t(`payment.allocAuto.taskStatus.${status}`),
      value: status,
    })),
  );

  /** 已配置的通道商户号(添加弹窗候选排除) */
  const usedChannelMchNos = computed(() => new Set(rows.value.map((row) => row.channelMchNo)));

  // 只读空态: 加载完成且无规则时用引导块替代空表格(带权限时展示大按钮进入编辑态)
  const showEmptyGuide = computed(() => !props.editing && !props.loading && rows.value.length === 0);

  /** 可添加的通道商户候选(排除已在规则行中的) */
  const addableChannelOptions = computed(() =>
    channelOptions.value.filter((option) => !usedChannelMchNos.value.has(option.channelMchNo)),
  );

  /** 弹窗内按关键词过滤候选(名称/编号/支付产品, 候选已全量返回, 本地过滤即可) */
  const pickerFilteredOptions = computed(() => {
    const keyword = pickerKeyword.value.trim().toLowerCase();
    if (!keyword) {
      return addableChannelOptions.value;
    }
    return addableChannelOptions.value.filter((option) =>
      `${option.label}${option.channelMchNo}${option.product ?? ''}`.toLowerCase().includes(keyword),
    );
  });

  /**
   * 接口规则行 → 编辑副本(延迟默认 30 分钟)
   */
  function toEditRow(row: AllocAutoConfigRow): AllocAutoEditRow {
    const delaySeconds = row.delaySeconds ?? DEFAULT_DELAY_SECONDS;
    return {
      ...row,
      delayMinutes: Math.round(delaySeconds / 60),
      delaySeconds,
      enabled: row.enabled !== false,
    };
  }

  /**
   * 编辑副本 → 规则行
   *
   * 延迟保持秒值(用户改动时才由输入控件换算), 未改动的行保留后端回读值,
   * 避免「后端按通道最小间隔取大」后的非整分钟值(如支付宝 30 秒)被分钟四舍五入后再次改写。
   */
  function toConfigRow(row: AllocAutoEditRow): AllocAutoConfigRow {
    return {
      channelMchNo: row.channelMchNo,
      channelMerchantName: row.channelMerchantName,
      delaySeconds: row.delaySeconds,
      enabled: row.enabled !== false,
      groupId: row.groupId,
      groupName: row.groupName,
      groupNo: row.groupNo,
      mchNo: row.mchNo,
      product: row.product,
    };
  }

  /**
   * 提交本地编辑结果给父级(登记数组引用, 父级回写同一数组时不重建编辑副本)
   */
  function commit() {
    const value = rows.value.map((row) => toConfigRow(row));
    lastEmitted = value;
    emit('update:modelValue', value);
  }

  // 父级整体赋值(加载完成/保存后回读/取消回滚)时重建编辑副本; 自身上抛的数组回写直接跳过
  watch(
    () => props.modelValue,
    (value) => {
      if (value && value === lastEmitted) {
        return;
      }
      rows.value = (value ?? []).map((row) => toEditRow(row));
    },
    { immediate: true },
  );

  /**
   * 应用切换/首屏: 通道商户候选加载, 分账组候选缓存按应用失效(规则行由父级经 v-model 传入)
   */
  function reloadChannelOptions() {
    groupOptionsMap.value = {};
    groupLoadingMap.value = {};
    groupRequests.clear();
    loadChannelOptions();
  }

  // 通道商户候选加载序号: 连续切换应用时只认最后一次响应, 避免旧应用候选覆盖新应用
  let channelToken = 0;

  /**
   * 加载可添加的通道商户候选(运营端按应用归属商户收窄)
   */
  function loadChannelOptions() {
    const token = ++channelToken;
    if (!props.appId) {
      channelOptions.value = [];
      channelLoading.value = false;
      return;
    }
    channelLoading.value = true;
    props.adapter
      .loadChannelMchOptions(props.appId)
      .then((list) => {
        if (token === channelToken) {
          channelOptions.value = list ?? [];
        }
      })
      .catch(() => {
        if (token === channelToken) {
          channelOptions.value = [];
        }
      })
      .finally(() => {
        if (token === channelToken) {
          channelLoading.value = false;
        }
      });
  }

  /**
   * 按通道商户懒加载分账组候选(已加载返回缓存, 加载中复用同一请求)
   */
  function ensureGroupOptions(channelMchNo?: string): Promise<AllocAutoGroupOption[]> {
    if (!channelMchNo) {
      return Promise.resolve([]);
    }
    const loaded = groupOptionsMap.value[channelMchNo];
    if (loaded) {
      return Promise.resolve(loaded);
    }
    const pending = groupRequests.get(channelMchNo);
    if (pending) {
      return pending;
    }
    groupLoadingMap.value[channelMchNo] = true;
    const request = props.adapter
      .loadGroupOptions(channelMchNo)
      .catch(() => [] as AllocAutoGroupOption[])
      .then((list) => {
        const options = list ?? [];
        groupOptionsMap.value[channelMchNo] = options;
        return options;
      })
      .finally(() => {
        groupLoadingMap.value[channelMchNo] = false;
        groupRequests.delete(channelMchNo);
      });
    groupRequests.set(channelMchNo, request);
    return request;
  }

  // 规则行增减通道商户时, 编辑态预加载各行分账组候选
  watch(
    [() => editable.value, () => rows.value.map((row) => row.channelMchNo).join(',')],
    () => {
      if (!editable.value) {
        return;
      }
      for (const row of rows.value) {
        void ensureGroupOptions(row.channelMchNo);
      }
    },
    { immediate: true },
  );

  /**
   * 通道商户展示名(名称缺失回退候选名称/编号)
   */
  function channelMchLabel(row: AllocAutoEditRow): string {
    return (
      row.channelMerchantName ||
      channelOptions.value.find((option) => option.channelMchNo === row.channelMchNo)?.label ||
      row.channelMchNo
    );
  }

  /**
   * 通道商户名称(取不到时返回空, 由 NameNoCell 只展示编号, 避免「编号(编号)」重复)
   */
  function channelMchName(row: AllocAutoEditRow): string {
    return (
      row.channelMerchantName ||
      channelOptions.value.find((option) => option.channelMchNo === row.channelMchNo)?.label ||
      ''
    );
  }

  /**
   * 支付产品展示名(编码 → 词条, 未知编码回退原值)
   */
  function productName(product?: string): string {
    if (!product) {
      return '';
    }
    const i18nKey = productI18nMap[product];
    return i18nKey ? $t(i18nKey) : product;
  }

  /**
   * 行内支付产品展示名(行上没有产品编码时按通道商户候选反解)
   */
  function productLabel(row: AllocAutoEditRow): string {
    const product =
      row.product || channelOptions.value.find((option) => option.channelMchNo === row.channelMchNo)?.product;
    return productName(product) || '-';
  }

  /**
   * 分账组下拉选项(已选组不在候选中时补回显项)
   */
  function groupOptionsOf(row: AllocAutoEditRow) {
    const options = (groupOptionsMap.value[row.channelMchNo] ?? [])
      .filter((item) => !!item.id)
      .map((item) => ({
        label: item.name,
        value: item.id,
      }));
    if (row.groupId && !options.some((option) => option.value === row.groupId)) {
      options.unshift({ label: row.groupName || row.groupNo || row.groupId, value: row.groupId });
    }
    return options;
  }

  /**
   * 分账组变更: 回填名称并上抛(提交只带主键)
   */
  function handleGroupChange(row: AllocAutoEditRow) {
    row.groupName = groupOptionsMap.value[row.channelMchNo]?.find((item) => item.id === row.groupId)?.name;
    commit();
  }

  /**
   * 启用状态变更
   */
  function handleEnabledChange(row: AllocAutoEditRow) {
    // a-switch 已通过 v-model 更新行值, 这里只需同步上线并上抛
    row.enabled = row.enabled !== false;
    commit();
  }

  /**
   * 延迟变更: 分钟录入, 落库按秒换算(留空 = 不传, 由后端按 30 分钟兜底)
   */
  function handleDelayChange(row: AllocAutoEditRow, value: null | number | string) {
    if (value === null || value === '') {
      row.delayMinutes = null;
      row.delaySeconds = undefined;
      commit();
      return;
    }
    const minutes = Number(value);
    if (!Number.isFinite(minutes)) {
      row.delayMinutes = null;
      row.delaySeconds = undefined;
      commit();
      return;
    }
    row.delayMinutes = minutes;
    row.delaySeconds = Math.round(minutes * 60);
    commit();
  }

  /**
   * 打开添加弹窗(每次打开重置关键词与勾选)
   */
  function openAddPicker() {
    if (addableChannelOptions.value.length === 0) {
      return;
    }
    pickerKeyword.value = '';
    pickerSelected.value = [];
    pickerVisible.value = true;
  }

  /**
   * 关闭添加弹窗并清空勾选
   */
  function handlePickerClose() {
    pickerVisible.value = false;
    pickerKeyword.value = '';
    pickerSelected.value = [];
  }

  /**
   * 勾选/取消候选(仅维护勾选集合, 确认时才入表)
   */
  function togglePickerItem(channelMchNo: string, checked: boolean) {
    if (checked) {
      if (!pickerSelected.value.includes(channelMchNo)) {
        pickerSelected.value = [...pickerSelected.value, channelMchNo];
      }
      return;
    }
    pickerSelected.value = pickerSelected.value.filter((value) => value !== channelMchNo);
  }

  /**
   * 追加一行规则(默认启用 + 延迟 30 分钟; 分账组等候选就绪后回填)
   */
  function appendRow(option: AllocAutoChannelOption) {
    rows.value.push({
      channelMchNo: option.channelMchNo,
      channelMerchantName: option.label,
      delayMinutes: DEFAULT_DELAY_SECONDS / 60,
      delaySeconds: DEFAULT_DELAY_SECONDS,
      enabled: true,
      mchNo: option.mchNo,
      product: option.product,
    });
  }

  /**
   * 确认添加: 勾选的通道商户批量入表
   *
   * 只有唯一分账组时自动选中, 多个时留空由保存前必填校验兜底;
   * 分组候选就绪后再回填, 避免首次进入编辑态时取不到候选。
   */
  async function handlePickerConfirm() {
    const selected = new Set(pickerSelected.value);
    const picked = addableChannelOptions.value.filter((option) => selected.has(option.channelMchNo));
    if (picked.length === 0) {
      return;
    }
    for (const option of picked) {
      appendRow(option);
    }
    handlePickerClose();
    await Promise.all(
      picked.map(async (option) => {
        const options = await ensureGroupOptions(option.channelMchNo);
        const candidates = options.filter((item) => !!item.id);
        const onlyGroup = candidates.length === 1 ? candidates[0] : undefined;
        const row = rows.value.find((item) => item.channelMchNo === option.channelMchNo);
        if (row && onlyGroup?.id) {
          row.groupId = onlyGroup.id;
          row.groupName = onlyGroup.name;
        }
      }),
    );
    commit();
  }

  /**
   * 删除规则行(仅编辑态可见; 只更新本地数组, 由宿主页保存时全量覆盖即删除该组合规则)
   */
  function handleRemove(row: AllocAutoEditRow) {
    confirm({
      title: $t('payment.allocAuto.confirm.removeTitle'),
      content: $t('payment.allocAuto.confirm.removeContent', { name: channelMchLabel(row) }),
      okText: $t('common.delete'),
      cancelText: $t('common.cancelText'),
      okButtonProps: { danger: true },
      onOk() {
        rows.value = rows.value.filter((item) => item.channelMchNo !== row.channelMchNo);
        commit();
      },
    });
  }

  /**
   * 执行记录状态展示名
   */
  function taskStatusLabel(status?: string): string {
    return status ? $t(`payment.allocAuto.taskStatus.${status}`) : '-';
  }

  /**
   * 执行记录状态标签颜色
   */
  function taskStatusColor(status?: string): string {
    return status ? (taskStatusColorMap[status] ?? 'default') : 'default';
  }

  /**
   * 打开执行记录抽屉: 固定当前行的 应用 + 通道商户, 重置筛选后立即查询
   */
  function openTaskDrawer(row: AllocAutoEditRow) {
    taskRow.value = row;
    taskQueryForm.value = {};
    taskPageConfig.value.currentPage = 1;
    taskDrawerVisible.value = true;
    queryTaskPage();
  }

  /**
   * 分页查询自动分账执行记录
   */
  function queryTaskPage() {
    taskLoading.value = true;
    props.adapter
      .taskPage({
        pageNo: taskPageConfig.value.currentPage,
        pageSize: taskPageConfig.value.pageSize,
        appId: props.appId,
        channelMchNo: taskRow.value?.channelMchNo,
        ...taskQueryForm.value,
      })
      .then((result) => {
        taskTableData.value = result.records ?? [];
        taskPageConfig.value.total = Number(result.total) || 0;
      })
      .catch(() => {
        taskTableData.value = [];
        taskPageConfig.value.total = 0;
      })
      .finally(() => {
        taskLoading.value = false;
      });
  }

  function handleTaskQuery() {
    taskPageConfig.value.currentPage = 1;
    queryTaskPage();
  }

  function handleTaskPageChange({ currentPage, pageSize }: { currentPage: number; pageSize: number }) {
    taskPageConfig.value.currentPage = currentPage;
    taskPageConfig.value.pageSize = pageSize;
    queryTaskPage();
  }

  // 仅「跳过/失败」的任务可重新执行(无分账管理权限不提供入口, 后端二次校验)
  function canRetryTask(row: AllocAutoTaskRecord): boolean {
    return props.canManage && RETRYABLE_STATUS.has(row.status ?? '');
  }

  /**
   * 重新执行任务(重置任务并立即执行)
   */
  function handleTaskRetry(row: AllocAutoTaskRecord) {
    if (!row.id) {
      return;
    }
    const id = row.id;
    confirm({
      title: $t('payment.allocAuto.confirm.retryTitle'),
      content: $t('payment.allocAuto.confirm.retryContent'),
      okText: $t('payment.allocAuto.task.retry'),
      cancelText: $t('common.cancelText'),
      onOk() {
        taskRetryingId.value = id;
        return props.adapter
          .taskRetry(id)
          .then(() => {
            message.success($t('payment.allocAuto.message.retrySuccess'));
            queryTaskPage();
          })
          .finally(() => {
            taskRetryingId.value = undefined;
          });
      },
    });
  }

  // 应用/商户变化(运营端同页切换上下文)时重载通道商户候选; 规则行由宿主页加载后经 v-model 传入
  watch(
    () => [props.appId, props.mchNo],
    () => {
      reloadChannelOptions();
    },
  );

  onMounted(() => {
    reloadChannelOptions();
  });
</script>

<template>
  <div>
    <!-- 规则主体: 一行一个通道商户, 编辑态行内直接维护分账组/延迟/启用, 由宿主统一保存(全量覆盖) -->
    <component
      :is="plain ? 'div' : 'a-card'"
      v-bind="plain ? {} : { size: 'small', title: $t('payment.allocAuto.title') }"
    >
      <!-- 只读空态: 无规则时用引导块替代空表格; 大按钮仅在有编辑条件时出现(宿主按管理权限与加载状态判定) -->
      <div v-if="showEmptyGuide" class="alloc-empty-guide">
        <IconifyIcon icon="lucide:split" class="text-muted-foreground/40 size-10" />
        <div class="text-sm text-muted-foreground">{{ $t('payment.allocAuto.empty') }}</div>
        <a-button v-if="canEdit" type="primary" size="large" @click="emit('edit')">
          {{ $t('payment.allocAuto.emptyAction') }}
        </a-button>
      </div>
      <vxe-table
        v-else
        :row-config="{ keyField: 'channelMchNo' }"
        :data="rows"
        :loading="loading"
        :empty-text="$t('payment.allocAuto.empty')"
      >
        <vxe-column field="channelMchNo" :title="$t('payment.allocAuto.column.channelMch')" :min-width="240" show-overflow>
          <template #default="{ row }">
            <NameNoCell :name="channelMchName(row)" :no="row.channelMchNo" />
          </template>
        </vxe-column>
        <vxe-column field="product" :title="$t('payment.allocAuto.column.product')" :min-width="140" show-overflow>
          <template #default="{ row }">
            {{ productLabel(row) }}
          </template>
        </vxe-column>
        <vxe-column field="groupId" :title="$t('payment.allocAuto.column.group')" :min-width="220">
          <template #default="{ row }">
            <a-select
              v-if="editable"
              v-model:value="row.groupId"
              :loading="groupLoadingMap[row.channelMchNo]"
              :options="groupOptionsOf(row)"
              :placeholder="
                groupOptionsOf(row).length > 0 ? $t('payment.allocAuto.groupPlaceholder') : $t('payment.allocAuto.groupEmpty')
              "
              :disabled="groupOptionsOf(row).length === 0"
              show-search
              option-filter-prop="label"
              style="width: 100%"
              @change="handleGroupChange(row)"
            />
            <span v-else>{{ row.groupName || row.groupNo || '-' }}</span>
          </template>
        </vxe-column>
        <vxe-column field="delaySeconds" :title="$t('payment.allocAuto.column.delay')" :width="190" align="center">
          <template #default="{ row }">
            <a-input-number
              v-if="editable"
              v-model:value="row.delayMinutes"
              :min="0"
              :max="MAX_DELAY_MINUTES"
              :precision="0"
              :addon-after="$t('payment.allocAuto.unit.minute')"
              :placeholder="$t('payment.allocAuto.delayPlaceholder')"
              style="width: 100%"
              @change="handleDelayChange(row, $event)"
            />
            <span v-else>{{ $t('payment.allocAuto.delayValue', { minutes: Math.round((row.delaySeconds ?? 1800) / 60) }) }}</span>
          </template>
        </vxe-column>
        <vxe-column field="enabled" :title="$t('payment.allocAuto.column.enabled')" :width="90" align="center">
          <template #default="{ row }">
            <a-switch v-if="editable" v-model:checked="row.enabled" @change="handleEnabledChange(row)" />
            <a-tag v-else :color="row.enabled ? 'green' : 'default'">
              {{ row.enabled ? $t('payment.allocAuto.status.enabled') : $t('payment.allocAuto.status.disabled') }}
            </a-tag>
          </template>
        </vxe-column>
        <vxe-column
          fixed="right"
          :width="actionColumnWidth"
          :show-overflow="false"
          :title="$t('payment.allocAuto.column.action')"
        >
          <template #default="{ row }">
            <a-space :size="2">
              <template #separator>
                <a-divider type="vertical" />
              </template>
              <a-button type="link" size="small" @click="openTaskDrawer(row)">
                {{ $t('payment.allocAuto.action.records') }}
              </a-button>
              <a-button v-if="editable" type="link" size="small" danger @click="handleRemove(row)">
                {{ $t('common.delete') }}
              </a-button>
            </a-space>
          </template>
        </vxe-column>
      </vxe-table>

      <!-- 编辑态添加入口: 弹窗勾选候选后批量入表(与分账组添加接收方同构); 只读态仅展示已配置行 -->
      <div v-if="editable" class="mt-3 flex flex-wrap items-center gap-3">
        <a-button
          type="primary"
          ghost
          :loading="channelLoading"
          :disabled="addableChannelOptions.length === 0"
          @click="openAddPicker"
        >
          {{ $t('payment.allocAuto.picker.title') }}
        </a-button>
        <span class="text-xs text-muted-foreground">{{ $t('payment.allocAuto.addHint') }}</span>
      </div>

      <div v-if="editable" class="mt-3 text-xs leading-5 text-muted-foreground">
        {{ $t('payment.allocAuto.delayTip') }}
      </div>
      <!-- 进入编辑态但没有分账管理权限时, 说明规则仍只读的原因 -->
      <div class="mt-3 text-xs leading-5 text-muted-foreground">
        {{ editing && !canManage ? $t('payment.allocAuto.readonlyHint') : $t('payment.allocAuto.desc') }}
      </div>
    </component>

    <!-- 添加通道商户: 候选为应用归属商户下支持分账的通道商户, 已在规则中的不出现; 确认后批量入表 -->
    <a-modal
      v-model:open="pickerVisible"
      :width="560"
      destroy-on-hidden
      :title="$t('payment.allocAuto.picker.title')"
      @cancel="handlePickerClose"
    >
      <div class="text-xs leading-5 text-muted-foreground">{{ $t('payment.allocAuto.picker.hint') }}</div>
      <div class="mt-3">
        <a-input
          v-model:value="pickerKeyword"
          allow-clear
          :placeholder="$t('payment.allocAuto.picker.searchPlaceholder')"
        />
      </div>
      <div class="mt-3 max-h-[360px] overflow-y-auto rounded-md border">
        <template v-if="pickerFilteredOptions.length > 0">
          <label
            v-for="item in pickerFilteredOptions"
            :key="item.channelMchNo"
            class="flex cursor-pointer items-start gap-3 border-b px-3 py-2.5 last:border-b-0 hover:bg-muted/60"
          >
            <a-checkbox
              :checked="pickerSelected.includes(item.channelMchNo)"
              @change="togglePickerItem(item.channelMchNo, $event.target.checked)"
            />
            <div class="min-w-0 flex-1">
              <div class="text-sm font-medium">
                {{ item.label
                }}<span class="text-muted-foreground ml-0.5 text-xs">({{ item.channelMchNo }})</span>
              </div>
              <div class="mt-1 text-xs text-muted-foreground">{{ productName(item.product) || '-' }}</div>
            </div>
          </label>
        </template>
        <div v-else class="py-8">
          <a-empty
            :description="
              pickerKeyword.trim() ? $t('payment.allocAuto.picker.emptyNoMatch') : $t('payment.allocAuto.addEmpty')
            "
          />
        </div>
      </div>
      <template #footer>
        <div class="flex items-center justify-between gap-3">
          <div class="text-xs text-muted-foreground">
            {{ $t('payment.allocAuto.picker.selectedCount', { count: pickerSelected.length }) }}
          </div>
          <a-space>
            <a-button @click="handlePickerClose">{{ $t('common.cancel') }}</a-button>
            <a-button type="primary" :disabled="pickerSelected.length === 0" @click="handlePickerConfirm">
              {{ $t('payment.allocAuto.action.add') }}
            </a-button>
          </a-space>
        </div>
      </template>
    </a-modal>

    <!-- 自动分账执行记录: 排查未自动分账, 跳过/失败任务可重新执行 -->
    <a-drawer
      v-model:open="taskDrawerVisible"
      :title="$t('payment.allocAuto.task.title')"
      :default-size="900"
      resizable
      destroy-on-hidden
    >
      <div class="mb-3 rounded-md bg-muted px-4 py-2 text-xs leading-5 text-muted-foreground">
        {{ $t('payment.allocAuto.task.desc', { name: taskRow ? channelMchLabel(taskRow) : '-' }) }}
      </div>

      <div class="mb-3 flex flex-wrap items-center gap-2">
        <a-input
          v-model:value="taskQueryForm.tradeNo"
          :placeholder="$t('payment.allocAuto.task.tradeNoPlaceholder')"
          allow-clear
          style="width: 220px"
          @press-enter="handleTaskQuery"
        />
        <a-select
          v-model:value="taskQueryForm.status"
          :options="taskStatusOptions"
          :placeholder="$t('payment.allocAuto.task.statusPlaceholder')"
          allow-clear
          style="width: 160px"
          @change="handleTaskQuery"
        />
        <a-button type="primary" @click="handleTaskQuery">{{ $t('payment.allocAuto.task.query') }}</a-button>
      </div>

      <vxe-table :row-config="{ keyField: 'id' }" :data="taskTableData" :loading="taskLoading">
        <vxe-column type="seq" :title="$t('payment.allocAuto.task.column.seq')" width="60" align="center" />
        <vxe-column field="status" :title="$t('payment.allocAuto.task.column.status')" :width="100" align="center">
          <template #default="{ row }">
            <a-tag :color="taskStatusColor(row.status)">{{ taskStatusLabel(row.status) }}</a-tag>
          </template>
        </vxe-column>
        <vxe-column field="tradeNo" :title="$t('payment.allocAuto.task.column.tradeNo')" :min-width="190" show-overflow />
        <vxe-column
          field="planTime"
          :title="$t('payment.allocAuto.task.column.planTime')"
          :min-width="170"
          formatter="formatDateTime"
        />
        <vxe-column
          field="finishTime"
          :title="$t('payment.allocAuto.task.column.finishTime')"
          :min-width="170"
          formatter="formatDateTime"
        />
        <vxe-column field="allocNo" :title="$t('payment.allocAuto.task.column.allocNo')" :min-width="190" show-overflow>
          <template #default="{ row }">{{ row.allocNo || '-' }}</template>
        </vxe-column>
        <!-- 原因超长省略, 悬浮看全文 -->
        <vxe-column field="reason" :title="$t('payment.allocAuto.task.column.reason')" :min-width="180" show-overflow>
          <template #default="{ row }">
            <span v-if="row.reason" :title="row.reason">{{ row.reason }}</span>
            <span v-else>-</span>
          </template>
        </vxe-column>
        <vxe-column
          fixed="right"
          :width="taskActionColumnWidth"
          :show-overflow="false"
          :title="$t('payment.allocAuto.task.column.action')"
          align="center"
        >
          <template #default="{ row }">
            <a-button
              v-if="canRetryTask(row)"
              type="link"
              size="small"
              :loading="taskRetryingId === row.id"
              @click="handleTaskRetry(row)"
            >
              {{ $t('payment.allocAuto.task.retry') }}
            </a-button>
            <span v-else>-</span>
          </template>
        </vxe-column>
      </vxe-table>

      <div class="mt-3 flex justify-end">
        <vxe-pager
          v-model:current-page="taskPageConfig.currentPage"
          v-model:page-size="taskPageConfig.pageSize"
          :total="taskPageConfig.total"
          @page-change="handleTaskPageChange"
        />
      </div>
    </a-drawer>
  </div>
</template>

<style scoped>
  /* 只读空态引导块: 图标 + 说明 + 进入编辑态的大按钮(无编辑条件时只保留图标与说明) */
  .alloc-empty-guide {
    display: flex;
    flex-direction: column;
    gap: 12px;
    align-items: center;
    justify-content: center;
    padding: 48px 0 32px;
  }
</style>
