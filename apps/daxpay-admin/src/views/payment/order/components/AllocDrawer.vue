<script lang="ts" setup>
  import type { AllocGroupMemberResult } from '@daxpay/ui-biz/components/alloc-group-manage';
  import type { AllocGroupOptionItem } from '@daxpay/ui-biz/components/alloc-group-select';
  import type { AllocReceiverOptionItem } from '@daxpay/ui-biz/components/alloc-receiver-select';

  import { computed, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { AllocGroupSelect } from '@daxpay/ui-biz/components/alloc-group-select';
  import { AllocReceiverSelect } from '@daxpay/ui-biz/components/alloc-receiver-select';
  import { ALLOC_RATIO_TOTAL, calcAllocAmount, formatRatioPercent } from '@daxpay/ui-biz/utils/alloc-ratio';

  import { AllocGroupApi, loadAllocGroupOptions } from '#/api/payment/global/alloc-group/alloc-group.api';
  import { loadAllocReceiverOptions } from '#/api/payment/global/alloc-receiver/alloc-receiver-options.api';
  import { AllocOrderApi, type AllocParam, type AllocReceiverParam } from '#/api/payment/order/alloc-order.api';
  import { useMessage } from '#/hooks/useMessage';
  import { yuanToFen } from '#/utils/pay-amount';

  defineOptions({ name: 'AllocDrawer' });

  /**
   * 发起分账抽屉
   *
   * 由支付交易列表/支付详情通过 ref.open(row) 调用, 经 fetchDetail 获取
   * tradeNo/amount/channel/mchNo/product/channelMchNo/refundableBalance。
   * 三种分账方式:
   * - manual: 手填接收方(类型/账号/姓名 + 金额, 原有能力)
   * - bound: 从该通道商户已报备接收方中选择(类型/账号/姓名自动带出并锁定) + 金额
   * - group: 选分账组, 提交只传组号(groupNo), 明细金额由后端按成员比例折算
   * 金额以元采集、提交转分; Web 只做单次分账, 提交固定 finishMode=auto(发起即完结)。
   */
  const props = defineProps<{
    /** 获取含 tradeNo/amount/channel/mchNo/product/channelMchNo 的订单详情 */
    fetchDetail: (id: string) => Promise<AllocOrderInfo>;
  }>();

  const emit = defineEmits<{ success: [] }>();

  const { confirm, message } = useMessage();

  /** 单次分账接收方上限(与后端 @Size(max = 50) 对齐) */
  const MAX_RECEIVERS = 50;

  /** 分账方式: 手填接收方 / 选已绑定接收方 / 按分账组 */
  type AllocMode = 'bound' | 'group' | 'manual';

  // 通道 → 支持的分账接收方类型(手填模式按通道过滤下拉)
  const CHANNEL_RECEIVER_TYPES: Record<string, string[]> = {
    wechat: ['MERCHANT_ID', 'PERSONAL_OPENID'],
    alipay: ['USER_ID', 'LOGIN_NAME'],
    douyin: ['MERCHANT_ID', 'PERSONAL_OPENID'],
  };

  // 接收方编辑态(金额以元存储, 提交时转分)
  interface AllocReceiverForm {
    /** 已报备接收方主键(仅「选已绑定接收方」方式有值) */
    receiverId?: string;
    receiverType: string;
    receiverAccount: string;
    receiverName: string;
    amount?: number;
  }

  // 订单信息(只读, open 时回填)
  interface AllocOrderInfo {
    /** 商户号(运营端代发必传) */
    mchNo?: string;
    tradeNo?: string;
    amount?: number;
    channel?: string;
    /** 支付产品(定位接收方档案所属通道: 直连/服务商) */
    product?: string;
    /** 通道商户号(接收方档案与分账组按通道商户归属) */
    channelMchNo?: string;
    /** 可退余额(分): 可分金额以上限口径展示, 缺失时回落到订单金额 */
    refundableBalance?: number;
  }

  const visible = ref(false);
  const loading = ref(false);
  const fetching = ref(false);

  const orderInfo = ref<AllocOrderInfo>({});

  // 分账方式(默认手填, 每次打开复位)
  const allocMode = ref<AllocMode>('manual');

  // 已选分账组号(按组方式提交, 与 receivers 二选一)
  const selectedGroupNo = ref<string>();
  // 已选分账组(取名称用于确认文案与成员加载)
  const selectedGroup = ref<AllocGroupOptionItem>();
  // 分账组成员(只读预览; 金额为前端按可分金额估算, 实际由后端按比例计算)
  const groupMembers = ref<AllocGroupMemberResult[]>([]);
  const groupLoading = ref(false);

  const formData = ref<{
    bizAllocNo: string;
    description: string;
    receivers: AllocReceiverForm[];
    title: string;
  }>({
    bizAllocNo: '',
    title: '',
    description: '',
    receivers: [],
  });

  // 表单实例(校验走 form rules, 不手写 message)
  const formRef = ref();

  // 顶层字段校验规则(接收方为动态数组, 各行字段 rules 内联在 form-item 上)
  const rules = computed(() => ({
    bizAllocNo: [{ required: true, message: $t('payment.order.action.allocBizAllocNoPlaceholder') }],
    title: [{ required: true, message: $t('payment.order.action.allocValidateTitle') }],
  }));

  // 分账金额校验(必填 + 不小于 0.01 元, 与后端 @DecimalMin 对齐)
  const amountRules = computed(() => [
    { required: true, message: $t('payment.order.action.allocValidateAmount') },
    { type: 'number' as const, min: 0.01, message: $t('payment.order.action.allocValidateAmount') },
  ]);

  // 已绑定接收方必选(选已绑定方式下每行必须从档案中选一个)
  const boundReceiverRules = computed(() => [{ required: true, message: $t('payment.order.alloc.boundRequired') }]);

  // 当前订单可用的接收方类型(按 channel 过滤)
  const receiverTypeOptions = computed(() => {
    const types = CHANNEL_RECEIVER_TYPES[orderInfo.value.channel ?? ''] ?? [];
    return types.map((v) => ({ value: v, label: $t(`payment.order.receiverType.${v}`) }));
  });

  /**
   * 个人 openid 类型必须填写明文姓名(微信/抖音通道硬性要求, 商户号/支付宝类型通道不使用姓名)
   */
  function needName(type: string): boolean {
    return type === 'PERSONAL_OPENID';
  }

  // 接收方账号输入提示 key(按类型动态, 类型本身已含通道语义: MERCHANT_ID/PERSONAL_OPENID=微信抖音, USER_ID/LOGIN_NAME=支付宝)
  const ACCOUNT_PLACEHOLDER_KEYS: Record<string, string> = {
    MERCHANT_ID: 'payment.order.action.allocAccountPlaceholderMerchantId',
    PERSONAL_OPENID: 'payment.order.action.allocAccountPlaceholderPersonalOpenid',
    USER_ID: 'payment.order.action.allocAccountPlaceholderUserId',
    LOGIN_NAME: 'payment.order.action.allocAccountPlaceholderLoginName',
  };

  /**
   * 接收方账号输入提示(按类型给出账号格式引导)
   */
  function accountPlaceholder(type: string): string {
    // 类型未选时用通用提示
    return $t(ACCOUNT_PLACEHOLDER_KEYS[type] ?? 'payment.order.action.allocReceiverAccountLabel');
  }

  // 订单金额(元)
  const orderAmountYuan = computed(() => (orderInfo.value.amount ?? 0) / 100);

  /**
   * 可分金额(分)
   *
   * 后端 resolveAllocatableAmount 口径 = 可退金额 − 已分账累计 − 在途分账;
   * 详情接口只带可退余额, 前端按上限口径展示(仅展示, 提交时后端按实际额度校验)。
   */
  const allocatableFen = computed(() => orderInfo.value.refundableBalance ?? orderInfo.value.amount ?? 0);
  const allocatableYuan = computed(() => allocatableFen.value / 100);

  // 接收方合计金额(元)
  const totalYuan = computed(() => formData.value.receivers.reduce((sum, r) => sum + (r.amount ?? 0), 0));

  // 合计是否超出可分金额
  const totalExceed = computed(() => yuanToFen(totalYuan.value)! > allocatableFen.value);

  // 接收方已达上限
  const receiverLimitReached = computed(() => formData.value.receivers.length >= MAX_RECEIVERS);

  // 组成员比例合计(万分比, 10000 = 100%)
  const groupRatioTotal = computed(() => groupMembers.value.reduce((sum, member) => sum + (member.ratio ?? 0), 0));

  // 组成员比例合计是否超出 100%
  const groupRatioExceed = computed(() => groupRatioTotal.value > ALLOC_RATIO_TOTAL);

  // 按分账组发起时的预计分账合计(元): 各成员 floor(可分金额 × 比例/10000) 之和, 尾差留存商户
  const groupTotalYuan = computed(
    () =>
      groupMembers.value.reduce((sum, member) => sum + calcAllocAmount(allocatableFen.value, member.ratio), 0) / 100,
  );

  // 组成员为空(无可折算明细, 提交前拦截)
  const groupEmpty = computed(() => !!selectedGroup.value && !groupLoading.value && groupMembers.value.length === 0);

  /**
   * 生成默认商户分账单号(幂等键, 同一商户不可重复)
   */
  function genBizAllocNo(): string {
    const ts = Date.now();
    const rand = Math.floor(Math.random() * 9000) + 1000;
    return `ALLOC${ts}${rand}`;
  }

  /**
   * 新建一行空接收方
   */
  function createReceiver(): AllocReceiverForm {
    return { receiverType: '', receiverAccount: '', receiverName: '', amount: undefined };
  }

  /**
   * 打开抽屉(先查详情拿 tradeNo/amount/channel/mchNo/product/channelMchNo)
   */
  async function open(row: { id?: string }) {
    visible.value = true;
    fetching.value = true;
    try {
      const detail = await props.fetchDetail(row.id!);
      orderInfo.value = detail;
      // 每次打开回到默认的手填方式, 清掉上次的分账组选择
      allocMode.value = 'manual';
      selectedGroupNo.value = undefined;
      selectedGroup.value = undefined;
      groupMembers.value = [];
      formData.value = {
        bizAllocNo: genBizAllocNo(),
        title: '',
        description: '',
        // 默认预置一行空接收方
        receivers: [createReceiver()],
      };
    } finally {
      fetching.value = false;
    }
  }

  /**
   * 切换分账方式: 手填与已绑定两种接收方录入方式互斥, 切换时重置为一行空接收方
   */
  function handleModeChange() {
    formRef.value?.clearValidate();
    formData.value.receivers = [createReceiver()];
  }

  /**
   * 选择分账组: 读取组成员做比例与预计金额预览(实际金额由后端按比例计算)
   */
  function handleGroupChange(item?: AllocGroupOptionItem) {
    selectedGroup.value = item;
    selectedGroupNo.value = item?.groupNo;
    groupMembers.value = [];
    if (!item?.groupNo) {
      return;
    }
    groupLoading.value = true;
    AllocGroupApi.memberList(item.groupNo)
      .then((res) => {
        groupMembers.value = res.data ?? [];
      })
      .catch(() => {
        groupMembers.value = [];
      })
      .finally(() => {
        groupLoading.value = false;
      });
  }

  /**
   * 选择已报备接收方: 回填类型/账号/姓名, 清空时恢复未选
   */
  function handleReceiverPick(receiver: AllocReceiverForm, item?: AllocReceiverOptionItem) {
    if (!item) {
      receiver.receiverId = undefined;
      receiver.receiverType = '';
      receiver.receiverAccount = '';
      receiver.receiverName = '';
      return;
    }
    receiver.receiverId = item.id;
    receiver.receiverType = item.receiverType ?? '';
    receiver.receiverAccount = item.receiverAccount ?? '';
    receiver.receiverName = item.receiverName ?? '';
  }

  /**
   * 接收方类型展示名(按组预览与已绑定接收方同口径)
   */
  function receiverTypeText(type?: string): string {
    return type ? $t(`payment.order.receiverType.${type}`) : '-';
  }

  /**
   * 添加接收方行(单次上限 50 个)
   */
  function addReceiver() {
    if (receiverLimitReached.value) {
      message.warning($t('payment.order.alloc.receiverLimit', { limit: MAX_RECEIVERS }));
      return;
    }
    formData.value.receivers.push(createReceiver());
  }

  /**
   * 删除接收方行(至少保留一行)
   */
  function removeReceiver(index: number) {
    if (formData.value.receivers.length > 1) {
      formData.value.receivers.splice(index, 1);
    }
  }

  /**
   * 提交发起分账(校验 → 二次确认 → 调用 API)
   * 字段校验走 form rules, 合计超限/比例超限为跨行校验单独拦截
   * 表单金额以元采集, 提交时前端换算为分; 单次分账固定 finishMode=auto(发起即完结)
   */
  async function submit() {
    try {
      await formRef.value?.validate();
    } catch {
      // 校验失败: 表单已标红定位到字段, 中止提交
      return;
    }
    // 按分账组: 只提交组号, 明细与金额由后端按组内比例折算
    if (allocMode.value === 'group') {
      if (!selectedGroup.value?.groupNo) {
        message.warning($t('payment.order.alloc.group.required'));
        return;
      }
      if (groupEmpty.value) {
        message.warning($t('payment.order.alloc.group.emptyMembers'));
        return;
      }
      if (groupRatioExceed.value) {
        message.warning($t('payment.order.alloc.group.ratioExceed'));
        return;
      }
      submitByGroup(selectedGroup.value.groupNo);
      return;
    }
    if (formData.value.receivers.length > MAX_RECEIVERS) {
      message.warning($t('payment.order.alloc.receiverLimit', { limit: MAX_RECEIVERS }));
      return;
    }
    // 合计超出可分金额(合计区已红色提示, 提交时兜底拦截)
    if (totalExceed.value) {
      message.warning($t('payment.order.alloc.amountExceed'));
      return;
    }
    const param: AllocParam = {
      // 运营端代发必须指定商户, 取原支付订单所属商户
      mchNo: orderInfo.value.mchNo!,
      bizAllocNo: formData.value.bizAllocNo.trim(),
      tradeNo: orderInfo.value.tradeNo,
      title: formData.value.title.trim(),
      description: formData.value.description.trim() || undefined,
      // Web 只做单次分账: 提交即完结, 剩余冻结资金解冻回商户
      finishMode: 'auto',
      receivers: formData.value.receivers.map<AllocReceiverParam>((r) => ({
        receiverType: r.receiverType,
        receiverAccount: r.receiverAccount.trim(),
        receiverName: r.receiverName.trim() || undefined,
        amount: yuanToFen(r.amount) ?? 0,
      })),
    };
    confirm({
      title: $t('payment.order.action.allocConfirmTitle'),
      content: $t('payment.order.action.allocConfirmContent', {
        amount: totalYuan.value.toFixed(2),
      }),
      onOk() {
        loading.value = true;
        return AllocOrderApi.create(param)
          .then(() => {
            message.success($t('payment.order.action.allocSuccess'));
            visible.value = false;
            emit('success');
          })
          .finally(() => {
            loading.value = false;
          });
      },
    });
  }

  /**
   * 按分账组发起(只传组号与公共字段, 不传 receivers; 预计金额仅供确认框展示)
   */
  function submitByGroup(groupNo: string) {
    const param: AllocParam = {
      // 运营端代发必须指定商户, 取原支付订单所属商户
      mchNo: orderInfo.value.mchNo!,
      bizAllocNo: formData.value.bizAllocNo.trim(),
      tradeNo: orderInfo.value.tradeNo,
      title: formData.value.title.trim(),
      description: formData.value.description.trim() || undefined,
      groupNo,
      // Web 只做单次分账: 提交即完结, 剩余冻结资金解冻回商户
      finishMode: 'auto',
    };
    confirm({
      title: $t('payment.order.action.allocConfirmTitle'),
      content: $t('payment.order.alloc.group.submitConfirm', {
        amount: groupTotalYuan.value.toFixed(2),
        group: selectedGroup.value?.name || groupNo,
      }),
      onOk() {
        loading.value = true;
        return AllocOrderApi.create(param)
          .then(() => {
            message.success($t('payment.order.action.allocSuccess'));
            visible.value = false;
            emit('success');
          })
          .finally(() => {
            loading.value = false;
          });
      },
    });
  }

  function handleClose() {
    visible.value = false;
    orderInfo.value = {};
    selectedGroupNo.value = undefined;
    selectedGroup.value = undefined;
    groupMembers.value = [];
    formData.value = { bizAllocNo: '', title: '', description: '', receivers: [] };
  }

  defineExpose({ open });
</script>

<template>
  <a-drawer
    v-model:open="visible"
    :title="$t('payment.order.action.allocDrawerTitle')"
    :default-size="720"
    @close="handleClose"
  >
    <a-spin :spinning="fetching">
      <!-- 分账资金提示 -->
      <div class="mb-4">
        <a-alert type="info" show-icon :message="$t('payment.order.action.allocTip')" />
      </div>

      <!-- 订单信息(只读) -->
      <div class="mb-4">
        <a-descriptions :column="1" size="small" bordered>
          <a-descriptions-item :label="$t('payment.order.field.tradeNo')">
            <span class="break-all font-mono text-sm">{{ orderInfo.tradeNo || '-' }}</span>
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.action.allocOrderAmountLabel')">
            <span class="font-semibold text-orange-600">¥{{ orderAmountYuan.toFixed(2) }}</span>
          </a-descriptions-item>
          <!-- 可分金额: 后端可分额度以可退余额为上限, 详情未带可退余额时回落到订单金额 -->
          <a-descriptions-item :label="$t('payment.order.alloc.allocatableLabel')">
            <span class="font-semibold text-orange-600">¥{{ allocatableYuan.toFixed(2) }}</span>
          </a-descriptions-item>
        </a-descriptions>
      </div>

      <a-form ref="formRef" layout="vertical" :model="formData" :rules="rules">
        <a-form-item :label="$t('payment.order.action.allocBizAllocNoLabel')" name="bizAllocNo">
          <a-input
            v-model:value="formData.bizAllocNo"
            :placeholder="$t('payment.order.action.allocBizAllocNoPlaceholder')"
            allow-clear
          />
        </a-form-item>
        <!-- 分账标题必输(后端 @NotBlank 同步约束) -->
        <a-form-item :label="$t('payment.order.action.allocTitleLabel')" name="title">
          <a-input
            v-model:value="formData.title"
            :placeholder="$t('payment.order.action.allocTitlePlaceholder')"
            allow-clear
          />
        </a-form-item>
        <a-form-item :label="$t('payment.order.action.allocDescLabel')">
          <a-textarea
            v-model:value="formData.description"
            :rows="2"
            :placeholder="$t('payment.order.action.allocDescPlaceholder')"
          />
        </a-form-item>

        <!-- 分账方式: 手填接收方 / 选已绑定接收方 / 按分账组 -->
        <a-divider orientation="left" plain>{{ $t('payment.order.alloc.modeLabel') }}</a-divider>
        <a-form-item class="!mb-4">
          <a-radio-group v-model:value="allocMode" button-style="solid" @change="handleModeChange">
            <a-radio-button value="manual">{{ $t('payment.order.alloc.mode.manual') }}</a-radio-button>
            <a-radio-button value="bound">{{ $t('payment.order.alloc.mode.bound') }}</a-radio-button>
            <a-radio-button value="group">{{ $t('payment.order.alloc.mode.group') }}</a-radio-button>
          </a-radio-group>
          <div class="mt-1 text-xs text-muted-foreground">
            <span v-if="allocMode === 'manual'">{{ $t('payment.order.alloc.mode.manualHint') }}</span>
            <span v-else-if="allocMode === 'bound'">{{ $t('payment.order.alloc.mode.boundHint') }}</span>
            <span v-else>{{ $t('payment.order.alloc.mode.groupHint') }}</span>
          </div>
        </a-form-item>

        <template v-if="allocMode === 'group'">
          <a-form-item :label="$t('payment.order.alloc.group.label')" required class="!mb-4">
            <AllocGroupSelect
              v-model="selectedGroupNo"
              :channel-mch-no="orderInfo.channelMchNo"
              :loader="loadAllocGroupOptions"
              @change="handleGroupChange"
            />
            <div class="mt-1 text-xs text-muted-foreground">{{ $t('payment.order.alloc.group.hint') }}</div>
          </a-form-item>

          <a-spin :spinning="groupLoading">
            <div v-if="selectedGroup" class="rounded-lg bg-background p-3">
              <div class="mb-2 text-sm font-medium">{{ $t('payment.order.alloc.group.memberPreview') }}</div>
              <vxe-table :data="groupMembers" size="small" :row-config="{ keyField: 'id' }">
                <vxe-column type="seq" :title="$t('common.seq')" width="60" align="center" />
                <vxe-column
                  field="receiverAccount"
                  :title="$t('payment.order.alloc.group.memberLabel')"
                  :min-width="200"
                  show-overflow
                >
                  <template #default="{ row }">
                    <div>{{ row.receiverName || row.receiverAccount || '-' }}</div>
                    <div class="text-xs text-muted-foreground">
                      {{ receiverTypeText(row.receiverType) }}
                      <span v-if="row.receiverName && row.receiverAccount">| {{ row.receiverAccount }}</span>
                    </div>
                  </template>
                </vxe-column>
                <vxe-column field="ratio" :title="$t('payment.order.alloc.ratioLabel')" :min-width="100" align="center">
                  <template #default="{ row }">{{ formatRatioPercent(row.ratio) }}</template>
                </vxe-column>
                <vxe-column
                  field="amount"
                  :title="$t('payment.order.alloc.group.estimatedAmount')"
                  :min-width="130"
                  align="right"
                >
                  <template #default="{ row }">
                    {{ (calcAllocAmount(allocatableFen, row.ratio) / 100).toFixed(2) }}
                  </template>
                </vxe-column>
              </vxe-table>
              <div v-if="groupEmpty" class="py-3 text-center text-xs text-muted-foreground">
                {{ $t('payment.order.alloc.group.emptyMembers') }}
              </div>
              <div
                class="mt-3 flex items-center justify-between rounded-lg p-3"
                :class="groupRatioExceed ? 'bg-red-50 dark:bg-red-500/10' : 'bg-background'"
              >
                <span class="text-sm text-muted-foreground">{{ $t('payment.order.alloc.group.ratioTotal') }}</span>
                <span class="text-sm font-semibold" :class="groupRatioExceed ? 'text-red-600' : ''">
                  {{ formatRatioPercent(groupRatioTotal) }}
                </span>
              </div>
              <div class="mt-2 flex items-center justify-between rounded-lg p-3 bg-background">
                <span class="text-sm text-muted-foreground">{{ $t('payment.order.alloc.group.estimatedTotal') }}</span>
                <span class="text-lg font-semibold">¥{{ groupTotalYuan.toFixed(2) }}</span>
              </div>
            </div>
          </a-spin>
        </template>

        <template v-else>
          <!-- 分账接收方动态表单 -->
          <a-divider orientation="left" plain>{{ $t('payment.order.action.allocReceiverSection') }}</a-divider>

          <div v-for="(receiver, index) in formData.receivers" :key="index" class="mb-3 rounded-lg bg-background p-3">
            <div class="mb-2 flex items-center justify-between">
              <span class="text-xs text-muted-foreground">#{{ index + 1 }}</span>
              <a-button
                v-if="formData.receivers.length > 1"
                type="link"
                size="small"
                danger
                @click="removeReceiver(index)"
              >
                {{ $t('common.delete') }}
              </a-button>
            </div>
            <!-- 选已绑定接收方: 从该通道商户已报备档案中选择, 类型/账号/姓名自动带出 -->
            <a-form-item
              v-if="allocMode === 'bound'"
              :label="$t('payment.order.alloc.boundSelectLabel')"
              :name="['receivers', index, 'receiverId']"
              :rules="boundReceiverRules"
              class="!mb-2"
            >
              <AllocReceiverSelect
                v-model="receiver.receiverId"
                :channel-mch-no="orderInfo.channelMchNo"
                :loader="loadAllocReceiverOptions"
                :mch-no="orderInfo.mchNo"
                :product="orderInfo.product"
                @change="handleReceiverPick(receiver, $event)"
              />
              <div v-if="receiver.receiverAccount" class="mt-1 text-xs text-muted-foreground">
                {{ receiverTypeText(receiver.receiverType) }} · {{ receiver.receiverAccount }}
                <span v-if="receiver.receiverName"> · {{ receiver.receiverName }}</span>
              </div>
            </a-form-item>
            <template v-else>
              <a-form-item
                :label="$t('payment.order.action.allocReceiverTypeLabel')"
                :name="['receivers', index, 'receiverType']"
                :rules="[{ required: true, message: $t('payment.order.action.allocValidateType') }]"
                class="!mb-2"
              >
                <a-select
                  v-model:value="receiver.receiverType"
                  :options="receiverTypeOptions"
                  :placeholder="$t('payment.order.action.allocReceiverTypePlaceholder')"
                />
              </a-form-item>
              <a-form-item
                :label="$t('payment.order.action.allocReceiverAccountLabel')"
                :name="['receivers', index, 'receiverAccount']"
                :rules="[
                  { required: true, whitespace: true, message: $t('payment.order.action.allocValidateAccount') },
                ]"
                class="!mb-2"
              >
                <a-input
                  v-model:value="receiver.receiverAccount"
                  :placeholder="accountPlaceholder(receiver.receiverType)"
                  allow-clear
                />
              </a-form-item>
              <!-- 姓名仅个人 openid 类型需要(微信/抖音要求明文实名; 商户号/支付宝类型通道不使用, 不展示) -->
              <a-form-item
                v-if="needName(receiver.receiverType)"
                :label="$t('payment.order.action.allocReceiverNameLabel')"
                :name="['receivers', index, 'receiverName']"
                :rules="[{ required: true, whitespace: true, message: $t('payment.order.action.allocValidateName') }]"
                class="!mb-2"
              >
                <a-input
                  v-model:value="receiver.receiverName"
                  :placeholder="$t('payment.order.action.allocReceiverNamePlaceholder')"
                  allow-clear
                />
              </a-form-item>
            </template>
            <a-form-item
              :label="$t('payment.order.action.allocAmountLabel')"
              :name="['receivers', index, 'amount']"
              :rules="amountRules"
              class="!mb-0"
            >
              <a-input-number
                v-model:value="receiver.amount"
                class="!w-full"
                :min="0.01"
                :precision="2"
                :step="0.01"
                :placeholder="$t('payment.order.action.allocAmountPlaceholder')"
              />
            </a-form-item>
          </div>

          <a-button type="dashed" block :disabled="receiverLimitReached" @click="addReceiver">
            + {{ $t('payment.order.action.allocAddReceiver') }}
          </a-button>
          <div v-if="receiverLimitReached" class="mt-2 text-xs text-muted-foreground">
            {{ $t('payment.order.alloc.receiverLimit', { limit: MAX_RECEIVERS }) }}
          </div>

          <!-- 合计金额(超出可分金额时红色提示) -->
          <div
            class="mt-4 flex items-center justify-between rounded-lg p-3"
            :class="totalExceed ? 'bg-red-50 dark:bg-red-500/10' : 'bg-background'"
          >
            <span class="text-sm text-muted-foreground">{{ $t('payment.order.action.allocTotalLabel') }}</span>
            <span class="text-lg font-semibold" :class="totalExceed ? 'text-red-600' : ''">
              ¥{{ totalYuan.toFixed(2) }} / ¥{{ allocatableYuan.toFixed(2) }}
            </span>
          </div>
        </template>
      </a-form>
    </a-spin>

    <template #footer>
      <div class="flex justify-end gap-2">
        <a-button @click="handleClose">{{ $t('common.cancel') }}</a-button>
        <a-button type="primary" :loading="loading" @click="submit">
          {{ $t('payment.order.action.alloc') }}
        </a-button>
      </div>
    </template>
  </a-drawer>
</template>
