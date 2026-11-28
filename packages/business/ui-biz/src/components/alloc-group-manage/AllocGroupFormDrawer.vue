<script lang="ts" setup>
  import type { AllocReceiverOptionItem, AllocReceiverOptionQuery } from '../alloc-receiver-select';
  import type { AllocChannelMchOption, AllocGroupApiAdapter, AllocGroupMemberResult, AllocGroupResult } from './types';

  import { computed, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { productI18nMap } from '../../enums/payment/productEnum';
  import { useMessage } from '../../hooks/useMessage';
  import { percentToRatio, ratioToPercent } from '../../utils/alloc-ratio';
  import { ChannelMerchantSelect } from '../channel';
  import { NameNoCell } from '../name-no-cell';

  defineOptions({ name: 'AllocGroupFormDrawer' });

  /**
   * 分账组表单抽屉(新建/编辑共用, 建组与配成员一屏完成)
   *
   * 归属只选通道商户(商户由通道商户自动带出), 组成员按「已报备接收方 + 分账比例」在表格内直接维护:
   * - 新建: 一次提交 create-with-members(成员可空), 建组与成员同一事务;
   * - 编辑: 归属只读, 先 update 改名称、再 members-save 全量覆盖成员;
   * - 比例后端存万分比整数(10000 = 100%), 界面按百分比录入, 换算只在提交/回显两个边界做;
   * - 合计超过 100% 或存在比例 <=0 的行禁止保存; 组内已解绑接收方须先移除才能保存(不静默删除)。
   */
  const props = withDefaults(
    defineProps<{
      /** 分账组接口适配器(各端注入) */
      adapter: AllocGroupApiAdapter;
      /**
       * 固定支付产品范围(通道子页注入)
       *
       * 单项时产品直接取该值, 不再依赖选中的通道商户反解; 多项时按选中通道商户反解; 通道商户候选同步按此收窄。
       */
      fixedProducts?: string[];
    }>(),
    { fixedProducts: () => [] },
  );

  const emit = defineEmits<{
    /** 保存成功(列表页刷新) */
    saved: [];
  }>();

  const { message } = useMessage();

  /** 绑定状态标签色(文案走 payment.allocGroup.bindStatus.*) */
  const BIND_STATUS_COLOR: Record<string, string> = {
    bound: 'green',
    fail: 'red',
    unbound: 'orange',
  };

  /** 单组最多接收方数量(与后端成员校验同口径) */
  const MAX_MEMBERS = 50;

  /** 接收方候选取数上限(前端提示「仅显示前 N 条」用) */
  const RECEIVER_OPTION_LIMIT = 50;

  /** 成员行(percent 为界面百分比, 提交时换算成万分比) */
  interface MemberRow {
    /** 接收方实时绑定状态(bound/unbound/fail) */
    bindStatus: string;
    /** 接收方绑定的通道应用 appId */
    channelAppId?: string;
    /** 界面百分比 */
    percent?: number;
    /** 接收方账号 */
    receiverAccount?: string;
    /** 接收方名称 */
    receiverName?: string;
    /** 接收方档案主键 */
    receiverRefId: string;
    /** 接收方类型 */
    receiverType?: string;
  }

  const visible = ref(false);
  const mode = ref<'create' | 'edit'>('create');
  const loading = ref(false);
  const saving = ref(false);
  const editingRow = ref<AllocGroupResult>();

  const form = ref<{
    channelMchNo?: string;
    defaultGroup: boolean;
    name: string;
  }>({ name: '', defaultGroup: false });

  /** 新建时预填的归属商户号(通道商户候选未命中时的接收方接口兜底) */
  const prefillMchNo = ref<string>();
  /** 编辑入口带入的支付产品(列表已按通道商户反解) */
  const editingProduct = ref<string>();

  /** 通道商户候选(新建选择与产品/归属商户反解共用) */
  const channelOptions = ref<AllocChannelMchOption[]>([]);
  const channelLoading = ref(false);

  /** 组成员草稿 */
  const memberRows = ref<MemberRow[]>([]);
  /** 编辑态成员回显是否失败(失败后禁止保存, 避免空成员覆盖整组配置) */
  const membersLoadFailed = ref(false);
  /** 成员区容器(从「成员配置」入口打开时滚动到该区) */
  const memberSectionRef = ref<HTMLElement>();
  /** 抽屉打开后要定位的分区 */
  const pendingSection = ref<'basic' | 'members'>('basic');

  // 批量勾选面板
  const pickerVisible = ref(false);
  const pickerKeyword = ref('');
  const pickerLoading = ref(false);
  const pickerItems = ref<AllocReceiverOptionItem[]>([]);
  const pickerSelected = ref<string[]>([]);
  let pickerTimer: ReturnType<typeof setTimeout> | undefined;
  let pickerRequestSeq = 0;

  const isEdit = computed(() => mode.value === 'edit');

  /** 固定单产品(通道子页只固定一个产品时直接决定产品, 多项时留空走通道商户反解) */
  const fixedProduct = computed(() => (props.fixedProducts.length === 1 ? (props.fixedProducts[0] ?? '') : ''));

  /** 当前选中的通道商户候选 */
  const selectedChannelOption = computed(() =>
    channelOptions.value.find((option) => option.channelMchNo === form.value.channelMchNo),
  );

  /** 当前支付产品(固定单产品 → 选中的通道商户 → 编辑入口带入) */
  const currentProduct = computed(
    () => fixedProduct.value || selectedChannelOption.value?.product || editingProduct.value || '',
  );

  /** 当前归属商户号(通道商户候选带出, 候选未命中时回落到带入值) */
  const currentMchNo = computed(
    () => selectedChannelOption.value?.mchNo || prefillMchNo.value || editingRow.value?.mchNo || '',
  );

  /** 编辑态通道商户展示的产品名(无产品时只展示通道商户号) */
  const editingProductLabel = computed(() => productLabel(currentProduct.value));

  /** 接收方是否可用(产品反解不到时 options 端点无法分派) */
  const receiverAvailable = computed(() => !!currentProduct.value);

  /** 已在组内的接收方引用(候选与追加时排除) */
  const usedReceiverIds = computed(() => new Set(memberRows.value.map((row) => row.receiverRefId)));

  /** 比例合计(百分比, 收敛两位小数) */
  const totalPercent = computed(() =>
    Number(memberRows.value.reduce((sum, row) => sum + (Number(row.percent) || 0), 0).toFixed(2)),
  );

  /** 合计是否超出 100% */
  const totalExceed = computed(() => totalPercent.value > 100);

  /** 未分配比例(尾差留存商户) */
  const restPercent = computed(() => Math.max(0, Number((100 - totalPercent.value).toFixed(2))));

  /** 是否存在比例 <=0 的行(新添加的成员默认空比例) */
  const hasInvalidRow = computed(() => memberRows.value.some((row) => !(Number(row.percent) > 0)));

  /** 成员是否已达上限 */
  const memberFull = computed(() => memberRows.value.length >= MAX_MEMBERS);

  /** 保存按钮可用条件(名称/归属齐全, 回显完成, 比例合法且合计不超 100%) */
  const canSave = computed(() => {
    if (saving.value || loading.value || !form.value.channelMchNo || !form.value.name.trim()) {
      return false;
    }
    if (memberRows.value.length > MAX_MEMBERS || totalExceed.value || hasInvalidRow.value) {
      return false;
    }
    return true;
  });

  /** 支付产品展示名(无产品时返回空, 由 NameNoCell 只展示通道商户号) */
  function productLabel(product?: string): string {
    if (!product) {
      return '';
    }
    const i18nKey = productI18nMap[product];
    return i18nKey ? $t(i18nKey) : product;
  }

  /** 接收方类型展示名(与成员抽屉/接收方管理同口径) */
  function typeText(type?: string): string {
    return type ? $t(`payment.allocGroup.receiverType.${type}`) : '-';
  }

  /** 绑定状态标签色 */
  function statusColor(status?: string): string {
    return (status && BIND_STATUS_COLOR[status]) || 'default';
  }

  /** 绑定状态展示名 */
  function statusText(status?: string): string {
    return status ? $t(`payment.allocGroup.bindStatus.${status}`) : '-';
  }

  /** 接收方候选展示名(姓名优先, 其次账号) */
  function receiverName(item: AllocReceiverOptionItem): string {
    return item.receiverName || item.receiverAccount || item.id || '-';
  }

  /** 通道商户候选是否落在本页固定产品范围内(未传固定产品时全量保留) */
  function matchFixedProduct(option: AllocChannelMchOption): boolean {
    if (props.fixedProducts.length === 0) {
      return true;
    }
    return props.fixedProducts.includes(option.product ?? '');
  }

  /**
   * 加载通道商户候选(只含支持分账的产品, 适配器已过滤; 通道子页按固定产品再收窄)
   */
  function loadChannelOptions() {
    channelLoading.value = true;
    return props.adapter
      .loadChannelMchOptions()
      .then((list) => {
        channelOptions.value = (list || []).filter((option) => matchFixedProduct(option));
      })
      .catch(() => {
        channelOptions.value = [];
      })
      .finally(() => {
        channelLoading.value = false;
      });
  }

  /** 带入的通道商户不在全集候选内时补一个回显项(仅用于下拉回显) */
  function ensureChannelOption() {
    const current = form.value.channelMchNo;
    if (!current || channelOptions.value.some((option) => option.channelMchNo === current)) {
      return;
    }
    channelOptions.value = [{ channelMchNo: current, label: current, value: current }, ...channelOptions.value];
  }

  /**
   * 编辑态回显成员(万分比转百分比; bindStatus 为后端实时值)
   */
  function loadMembers() {
    const groupNo = editingRow.value?.groupNo;
    if (!groupNo) {
      memberRows.value = [];
      return Promise.resolve();
    }
    loading.value = true;
    membersLoadFailed.value = false;
    return props.adapter
      .memberList(groupNo)
      .then((list) => {
        memberRows.value = (list || []).map<MemberRow>((item: AllocGroupMemberResult) => ({
          bindStatus: item.bindStatus || 'bound',
          channelAppId: item.channelAppId,
          percent: ratioToPercent(item.ratio),
          receiverAccount: item.receiverAccount,
          receiverName: item.receiverName,
          receiverRefId: item.receiverRefId || '',
          receiverType: item.receiverType,
        }));
      })
      .catch(() => {
        memberRows.value = [];
        membersLoadFailed.value = true;
      })
      .finally(() => {
        loading.value = false;
      });
  }

  /** 清空成员草稿与勾选面板状态 */
  function resetMembers() {
    memberRows.value = [];
    membersLoadFailed.value = false;
    pickerVisible.value = false;
    pickerKeyword.value = '';
    pickerSelected.value = [];
    pickerItems.value = [];
    pickerRequestSeq += 1;
    if (pickerTimer) {
      clearTimeout(pickerTimer);
      pickerTimer = undefined;
    }
  }

  /**
   * 打开新建抽屉(带入查询条已选/上下文锁定的通道商户, 商户仅用于接收方接口兜底)
   */
  async function openCreate(prefill?: { channelMchNo?: string; mchNo?: string }) {
    mode.value = 'create';
    editingRow.value = undefined;
    editingProduct.value = undefined;
    prefillMchNo.value = prefill?.mchNo;
    form.value = { channelMchNo: prefill?.channelMchNo, defaultGroup: false, name: '' };
    resetMembers();
    pendingSection.value = 'basic';
    visible.value = true;
    await loadChannelOptions();
    ensureChannelOption();
  }

  /**
   * 打开编辑抽屉(归属只读, 按组号拉成员回显; focus=members 时打开后定位成员区)
   */
  async function openEdit(row: AllocGroupResult, product?: string, focus: 'basic' | 'members' = 'basic') {
    mode.value = 'edit';
    editingRow.value = row;
    editingProduct.value = product || '';
    prefillMchNo.value = undefined;
    form.value = {
      channelMchNo: row.channelMchNo,
      defaultGroup: !!row.defaultGroup,
      name: row.name || '',
    };
    resetMembers();
    pendingSection.value = focus;
    visible.value = true;
    // 通道商户全集用于产品/归属商户反解, 失败不影响已带入的产品
    loadChannelOptions();
    await loadMembers();
  }

  /**
   * 通道商户变更(组成员属于原通道商户, 直接清空避免提交串组数据)
   */
  function handleChannelChange(value?: string) {
    if ((value || '') !== (form.value.channelMchNo || '')) {
      if (memberRows.value.length > 0) {
        message.warning($t('payment.allocGroup.message.channelChanged'));
      }
      memberRows.value = [];
    }
    form.value.channelMchNo = value;
  }

  /**
   * 加载批量勾选候选(仅当前通道商户下已绑定接收方, 排除已在组内的)
   */
  function loadPickerOptions() {
    if (!receiverAvailable.value || !form.value.channelMchNo) {
      pickerItems.value = [];
      return;
    }
    const seq = ++pickerRequestSeq;
    pickerLoading.value = true;
    const query: AllocReceiverOptionQuery = {
      channelMchNo: form.value.channelMchNo,
      keyword: pickerKeyword.value.trim() || undefined,
      limit: RECEIVER_OPTION_LIMIT,
      mchNo: currentMchNo.value || undefined,
      product: currentProduct.value,
    };
    props.adapter
      .loadReceiverOptions(query)
      .then((res) => {
        if (seq !== pickerRequestSeq) {
          return;
        }
        const used = usedReceiverIds.value;
        pickerItems.value = (res.records ?? []).filter((item) => !!item.id && !used.has(item.id));
      })
      .catch(() => {
        if (seq === pickerRequestSeq) {
          pickerItems.value = [];
        }
      })
      .finally(() => {
        if (seq === pickerRequestSeq) {
          pickerLoading.value = false;
        }
      });
  }

  /** 打开批量勾选面板 */
  function openPicker() {
    if (memberFull.value) {
      message.warning($t('payment.allocGroup.message.maxMembers', { max: MAX_MEMBERS }));
      return;
    }
    pickerKeyword.value = '';
    pickerSelected.value = [];
    pickerItems.value = [];
    pickerVisible.value = true;
    loadPickerOptions();
  }

  /** 搜索防抖 300ms */
  function handlePickerSearch() {
    if (pickerTimer) {
      clearTimeout(pickerTimer);
    }
    pickerTimer = setTimeout(() => {
      pickerTimer = undefined;
      loadPickerOptions();
    }, 300);
  }

  /** 关闭勾选面板 */
  function handlePickerClose() {
    pickerVisible.value = false;
    pickerRequestSeq += 1;
    if (pickerTimer) {
      clearTimeout(pickerTimer);
      pickerTimer = undefined;
    }
  }

  /** 勾选/取消候选 */
  function togglePickerItem(item: AllocReceiverOptionItem, checked: boolean) {
    const id = item.id;
    if (!id) {
      return;
    }
    if (checked) {
      if (!pickerSelected.value.includes(id)) {
        pickerSelected.value = [...pickerSelected.value, id];
      }
      return;
    }
    pickerSelected.value = pickerSelected.value.filter((value) => value !== id);
  }

  /**
   * 确认添加: 批量追加到成员表, 比例默认空(0), 超过单组上限时只收下允许的人数
   */
  function handlePickerConfirm() {
    const selected = pickerItems.value.filter(
      (item) => !!item.id && pickerSelected.value.includes(item.id),
    );
    if (selected.length === 0) {
      return;
    }
    const remaining = MAX_MEMBERS - memberRows.value.length;
    if (remaining <= 0) {
      message.warning($t('payment.allocGroup.message.maxMembers', { max: MAX_MEMBERS }));
      return;
    }
    const accepted = selected.slice(0, remaining);
    if (accepted.length < selected.length) {
      message.warning(
        $t('payment.allocGroup.message.maxMembersPartial', {
          count: accepted.length,
          max: MAX_MEMBERS,
        }),
      );
    }
    const existed = usedReceiverIds.value;
    const rows: MemberRow[] = accepted
      .filter((item) => !!item.id && !existed.has(item.id))
      .map((item) => ({
        bindStatus: 'bound',
        channelAppId: item.channelAppId,
        percent: undefined,
        receiverAccount: item.receiverAccount,
        receiverName: item.receiverName,
        receiverRefId: item.id as string,
        receiverType: item.receiverType,
      }));
    memberRows.value = [...memberRows.value, ...rows];
    handlePickerClose();
  }

  /** 移除成员草稿行(未保存, 直接移出) */
  function handleRemove(row: MemberRow) {
    memberRows.value = memberRows.value.filter((item) => item !== row);
  }

  /** 抽屉关闭 */
  function handleClose() {
    visible.value = false;
    resetMembers();
    editingRow.value = undefined;
  }

  /** 抽屉打开完成: 「成员配置」入口定位到成员区 */
  function handleAfterOpenChange(open: boolean) {
    if (!open) {
      return;
    }
    const section = pendingSection.value;
    pendingSection.value = 'basic';
    if (section === 'members') {
      memberSectionRef.value?.scrollIntoView({ block: 'start' });
    }
  }

  /** 保存成功后关闭并通知列表刷新 */
  function closeAfterSave() {
    visible.value = false;
    resetMembers();
    editingRow.value = undefined;
    emit('saved');
  }

  /** 成员行 → 提交参数(百分比转万分比) */
  function buildMemberParams() {
    return memberRows.value.map((row) => ({
      ratio: percentToRatio(row.percent) ?? 0,
      receiverRefId: row.receiverRefId,
    }));
  }

  /**
   * 保存: 新建走 create-with-members(成员可空); 编辑先 update 名称再 members-save 全量覆盖成员
   */
  function handleSave() {
    if (saving.value || loading.value) {
      return;
    }
    if (!form.value.channelMchNo) {
      message.warning($t('payment.allocGroup.message.selectChannelMch'));
      return;
    }
    const name = form.value.name.trim();
    if (!name) {
      message.warning($t('payment.allocGroup.message.nameRequired'));
      return;
    }
    if (memberRows.value.length > MAX_MEMBERS) {
      message.warning($t('payment.allocGroup.message.maxMembers', { max: MAX_MEMBERS }));
      return;
    }
    if (totalExceed.value) {
      message.warning($t('payment.allocGroup.message.totalExceed'));
      return;
    }
    if (hasInvalidRow.value) {
      message.warning($t('payment.allocGroup.message.invalidRatio'));
      return;
    }
    if (memberRows.value.some((row) => !row.receiverRefId)) {
      message.warning($t('payment.allocGroup.message.missingReceiver'));
      return;
    }
    const members = buildMemberParams();
    if (isEdit.value) {
      if (membersLoadFailed.value) {
        message.warning($t('payment.allocGroup.message.memberLoadFailed'));
        return;
      }
      if (!editingRow.value?.groupNo) {
        message.warning($t('payment.allocGroup.message.missingGroupNo'));
        return;
      }
      if (memberRows.value.some((row) => row.bindStatus !== 'bound')) {
        message.warning($t('payment.allocGroup.message.unboundMembers'));
        return;
      }
      const id = editingRow.value?.id;
      if (!id) {
        message.warning($t('payment.allocGroup.message.missingGroupId'));
        return;
      }
      saving.value = true;
      props.adapter
        .update({ id, name })
        .then(() => props.adapter.membersSave({ id, members }))
        .then(() => {
          message.success($t('payment.allocGroup.message.saveSuccess'));
          closeAfterSave();
        })
        .finally(() => {
          saving.value = false;
        });
      return;
    }
    saving.value = true;
    props.adapter
      .createWithMembers({
        channelMchNo: form.value.channelMchNo,
        defaultGroup: form.value.defaultGroup,
        members,
        name,
      })
      .then(() => {
        message.success($t('payment.allocGroup.message.createSuccess'));
        closeAfterSave();
      })
      .finally(() => {
        saving.value = false;
      });
  }

  defineExpose({ openCreate, openEdit });
</script>

<template>
  <div>
    <a-drawer
      v-model:open="visible"
      :default-size="1080"
      resizable
      destroy-on-hidden
      :mask-closable="false"
      :title="isEdit ? $t('payment.allocGroup.form.editTitle') : $t('payment.allocGroup.form.createTitle')"
      :after-open-change="handleAfterOpenChange"
      @close="handleClose"
    >
      <a-spin :spinning="loading">
        <div class="border-b border-border pb-4">
          <div class="mb-4 flex flex-wrap items-baseline gap-2">
            <span class="text-sm font-semibold">{{ $t('payment.allocGroup.form.sectionBasic') }}</span>
            <span class="text-xs text-muted-foreground">
              {{ $t('payment.allocGroup.form.sectionBasicHint') }}
            </span>
          </div>
          <div class="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div>
              <div class="mb-1 text-xs text-muted-foreground">
                <span class="text-red-500">*</span>
                {{ $t('payment.allocGroup.form.channelMch') }}
              </div>
              <template v-if="isEdit">
                <div class="flex h-8 items-center rounded-md bg-muted px-3 text-sm">
                  <NameNoCell :name="editingProductLabel" :no="form.channelMchNo" />
                </div>
                <div class="mt-1 text-xs text-muted-foreground">
                  {{ $t('payment.allocGroup.form.channelMchLocked') }}
                </div>
              </template>
              <template v-else>
                <ChannelMerchantSelect
                  :value="form.channelMchNo"
                  :disabled="channelLoading"
                  :options="channelOptions"
                  :placeholder="$t('payment.allocGroup.form.channelMchPlaceholder')"
                  @change="handleChannelChange"
                />
                <div class="mt-1 text-xs text-muted-foreground">
                  {{ $t('payment.allocGroup.form.channelMchHint') }}
                </div>
              </template>
            </div>
            <div>
              <div class="mb-1 text-xs text-muted-foreground">
                <span class="text-red-500">*</span>
                {{ $t('payment.allocGroup.form.name') }}
              </div>
              <a-input
                v-model:value="form.name"
                :maxlength="64"
                allow-clear
                :placeholder="$t('payment.allocGroup.form.namePlaceholder')"
              />
            </div>
            <div v-if="!isEdit">
              <div class="mb-1 text-xs text-muted-foreground">
                {{ $t('payment.allocGroup.form.defaultGroup') }}
              </div>
              <a-switch v-model:checked="form.defaultGroup" />
              <div class="mt-1 text-xs text-muted-foreground">
                {{ $t('payment.allocGroup.form.defaultGroupHint') }}
              </div>
            </div>
          </div>
          <div class="mt-3 rounded-md bg-muted px-3 py-2 text-xs leading-5 text-muted-foreground">
            {{
              $t('payment.allocGroup.form.belongMch', {
                mchNo: currentMchNo || $t('payment.allocGroup.form.belongMchEmpty'),
              })
            }}
          </div>
        </div>

        <div ref="memberSectionRef" class="py-4">
          <div class="mb-3 flex flex-wrap items-center gap-2">
            <span class="text-sm font-semibold">{{ $t('payment.allocGroup.form.sectionMembers') }}</span>
            <span class="text-xs text-muted-foreground">
              {{ $t('payment.allocGroup.form.sectionMembersHint', { max: MAX_MEMBERS }) }}
            </span>
            <div class="flex-1"></div>
            <a-tag :color="memberRows.length > 0 ? 'blue' : undefined">
              {{ $t('payment.allocGroup.form.memberCount', { count: memberRows.length }) }}
            </a-tag>
          </div>
          <div class="mb-3 flex flex-wrap items-center gap-3">
            <a-button type="primary" ghost :disabled="memberFull" @click="openPicker">
              {{ $t('payment.allocGroup.action.addReceiver') }}
            </a-button>
            <span class="text-xs text-muted-foreground">{{ $t('payment.allocGroup.form.addHint') }}</span>
          </div>
          <div v-if="form.channelMchNo && !receiverAvailable" class="mb-3">
            <a-alert type="warning" show-icon :message="$t('payment.allocGroup.form.receiverUnavailable')" />
          </div>

          <vxe-table
            :data="memberRows"
            :row-config="{ keyField: 'receiverRefId' }"
            :empty-text="$t('payment.allocGroup.form.memberEmptyText')"
            size="small"
          >
            <vxe-column type="seq" :title="$t('payment.allocGroup.column.seq')" width="60" align="center" />
            <vxe-column field="receiverName" :title="$t('payment.allocGroup.column.receiver')" :min-width="220" show-overflow>
              <template #default="{ row }">
                <NameNoCell :name="row.receiverName" :no="row.receiverAccount" />
              </template>
            </vxe-column>
            <vxe-column field="receiverType" :title="$t('payment.allocGroup.column.receiverType')" :min-width="120">
              <template #default="{ row }">{{ typeText(row.receiverType) }}</template>
            </vxe-column>
            <vxe-column field="channelAppId" :title="$t('payment.allocGroup.column.channelAppId')" :min-width="150" show-overflow>
              <template #default="{ row }">{{ row.channelAppId || '-' }}</template>
            </vxe-column>
            <vxe-column field="bindStatus" :title="$t('payment.allocGroup.column.bindStatus')" :width="100" align="center">
              <template #default="{ row }">
                <a-tag :color="statusColor(row.bindStatus)">{{ statusText(row.bindStatus) }}</a-tag>
              </template>
            </vxe-column>
            <vxe-column field="percent" :title="$t('payment.allocGroup.column.ratio')" :width="150" align="center">
              <template #default="{ row }">
                <a-input-number
                  v-model:value="row.percent"
                  class="w-full"
                  :min="0.01"
                  :max="100"
                  :precision="2"
                  :step="0.01"
                  addon-after="%"
                  :placeholder="$t('payment.allocGroup.members.ratioPlaceholder')"
                  size="small"
                />
              </template>
            </vxe-column>
            <vxe-column fixed="right" :width="90" :show-overflow="false" :title="$t('payment.allocGroup.column.action')" align="center">
              <template #default="{ row }">
                <a-button type="link" size="small" danger @click="handleRemove(row)">
                  {{ $t('payment.allocGroup.action.remove') }}
                </a-button>
              </template>
            </vxe-column>
          </vxe-table>

          <div class="mt-4 rounded-lg border border-border p-3" :class="totalExceed ? 'border-red-300 bg-red-50' : ''">
            <div class="flex flex-wrap items-center gap-3 text-sm">
              <span class="text-muted-foreground">{{ $t('payment.allocGroup.form.totalLabel') }}</span>
              <span class="text-lg font-semibold" :class="totalExceed ? 'text-red-600' : ''">{{ totalPercent }}%</span>
              <a-tag :color="totalExceed ? 'red' : totalPercent === 100 ? 'green' : 'blue'">
                {{
                  totalExceed
                    ? $t('payment.allocGroup.form.totalExceedTag')
                    : totalPercent === 100
                      ? $t('payment.allocGroup.form.totalDoneTag')
                      : $t('payment.allocGroup.form.totalRestTag', { percent: restPercent })
                }}
              </a-tag>
              <div class="flex-1"></div>
              <span class="text-xs text-muted-foreground">
                {{ $t('payment.allocGroup.form.totalMeta', { count: memberRows.length }) }}
              </span>
            </div>
            <div class="mt-2">
              <a-progress
                :percent="Math.min(totalPercent, 100)"
                :show-info="false"
                :status="totalExceed ? 'exception' : 'normal'"
                size="small"
              />
            </div>
            <div v-if="totalExceed" class="mt-2 text-xs text-red-600">
              {{ $t('payment.allocGroup.form.totalExceedHint', { percent: totalPercent }) }}
            </div>
            <div v-else-if="hasInvalidRow" class="mt-2 text-xs text-orange-600">
              {{ $t('payment.allocGroup.form.totalInvalidHint') }}
            </div>
          </div>
        </div>
      </a-spin>

      <template #footer>
        <div class="flex w-full flex-wrap items-center gap-3">
          <span class="text-xs text-muted-foreground">
            {{
              memberRows.length === 0
                ? $t('payment.allocGroup.form.footerEmpty')
                : $t('payment.allocGroup.form.footerSubmit', {
                    count: memberRows.length,
                    percent: totalPercent,
                  })
            }}
          </span>
          <div class="flex-1"></div>
          <a-button :disabled="saving" @click="handleClose">{{ $t('payment.allocGroup.action.cancel') }}</a-button>
          <a-button type="primary" :disabled="!canSave" :loading="saving" @click="handleSave">
            {{ isEdit ? $t('payment.allocGroup.action.save') : $t('payment.allocGroup.action.createSubmit') }}
          </a-button>
        </div>
      </template>
    </a-drawer>

    <a-modal
      v-model:open="pickerVisible"
      :width="560"
      destroy-on-hidden
      :title="$t('payment.allocGroup.picker.title')"
      @cancel="handlePickerClose"
    >
      <div class="text-xs leading-5 text-muted-foreground">{{ $t('payment.allocGroup.picker.hint') }}</div>
      <div class="mt-3">
        <a-input
          v-model:value="pickerKeyword"
          allow-clear
          :placeholder="$t('payment.allocGroup.picker.searchPlaceholder')"
          @change="handlePickerSearch"
        />
      </div>
      <div class="mt-3 max-h-[360px] overflow-y-auto rounded-md border">
        <a-spin :spinning="pickerLoading">
          <template v-if="pickerItems.length > 0">
            <label
              v-for="item in pickerItems"
              :key="item.id"
              class="flex cursor-pointer items-start gap-3 border-b px-3 py-2.5 last:border-b-0 hover:bg-muted/60"
            >
              <a-checkbox
                :checked="!!item.id && pickerSelected.includes(item.id)"
                @change="togglePickerItem(item, $event.target.checked)"
              />
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-sm font-medium">{{ receiverName(item) }}</span>
                  <a-tag color="green">{{ $t('payment.allocGroup.tag.reported') }}</a-tag>
                </div>
                <div class="mt-1 text-xs text-muted-foreground">
                  {{ typeText(item.receiverType) }} · {{ item.receiverAccount || '-' }}
                  <template v-if="item.channelAppId"> · {{ item.channelAppId }}</template>
                </div>
              </div>
            </label>
          </template>
          <div v-else class="py-8">
            <a-empty
              :description="
                receiverAvailable
                  ? $t('payment.allocGroup.picker.empty')
                  : $t('payment.allocGroup.picker.emptyUnavailable')
              "
            />
          </div>
        </a-spin>
      </div>
      <template #footer>
        <div class="flex items-center justify-between gap-3">
          <div class="text-xs text-muted-foreground">
            {{ $t('payment.allocGroup.picker.selectedCount', { count: pickerSelected.length }) }}
          </div>
          <a-space>
            <a-button @click="handlePickerClose">{{ $t('payment.allocGroup.action.cancel') }}</a-button>
            <a-button type="primary" :disabled="pickerSelected.length === 0" @click="handlePickerConfirm">
              {{ $t('payment.allocGroup.action.add') }}
            </a-button>
          </a-space>
        </div>
      </template>
    </a-modal>
  </div>
</template>
