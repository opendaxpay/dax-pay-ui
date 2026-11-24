<script lang="ts" setup>
  import type { EntitySelectOption } from '@daxpay/ui-biz/components/entity-select';

  import type { VirtualDeviceGenerateParam } from '#/api/payment/device/virtual.api';

  import { computed, nextTick, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { EntitySelect } from '@daxpay/ui-biz/components/entity-select';
  import dayjs from 'dayjs';

  import { VirtualDeviceApi } from '#/api/payment/device/virtual.api';
  import { MchAppInfoApi } from '#/api/payment/merchant/mch-app-info.api';
  import { MerchantApi } from '#/api/payment/merchant/merchant.api';
  import { MchStoreInfoApi } from '#/api/payment/merchant/store.api';
  import { useMessage } from '#/hooks/useMessage';

  /** 生成上下文(由列表页按当前筛选带入) */
  type GenerateContext = {
    /** 当前商户号(空=全局台账进入) */
    mchNo?: string;
    /** 当前门店号(门店工作台进入) */
    storeNo?: string;
  };

  /**
   * 生成虚拟设备抽屉(简版: 无批次号查重/无 CSV 导出)
   *
   * 虚拟设备的定位是"系统产出": 填数量 → 二次确认 → 平台按 VD+日期+随机段产号
   * 与入库一个事务原子完成, 运营不需要准备或导入设备号。
   * 归属可选: 从商户/门店工作台带参进入时默认"绑定到当前商户"(生成即归属, 当前商户视图直接可见),
   * 可切回"入平台库存"(未分配, 后续在列表绑定); 全局台账进入时固定入平台库存。
   * 生成成功即关闭抽屉, 列表按本批批次号自动筛选, 新生成的设备可直接核对/导出。
   */
  defineOptions({ name: 'DeviceVirtualGenerateDrawer' });

  const emit = defineEmits<{
    (e: 'ok', payload: { appId?: string; batchNo: string; mchNo?: string; storeNo?: string }): void;
  }>();

  const { confirm, message } = useMessage();

  /** 单次生成上限(与后端号段生成上限一致) */
  const MAX_COUNT = 5000;

  const visible = ref(false);
  const submitting = ref(false);
  const formRef = ref();

  // 生成上下文: 有商户号时提供「绑定当前商户 / 入平台库存」归属选择
  const context = ref<GenerateContext>({});
  // 归属模式: bind=生成即绑定当前商户, stock=入平台库存(未分配)
  const ownerMode = ref<'bind' | 'stock'>('stock');
  // 当前商户名(上下文商户名查询结果, 查询失败回落商户号展示)
  const mchName = ref('');
  // 应用下拉(绑定当前商户时按商户级联, 可空=全部应用)
  const appOptions = ref<EntitySelectOption[]>([]);
  // 门店下拉(绑定当前商户时按商户级联, 可空=商户通用)
  const storeOptions = ref<EntitySelectOption[]>([]);

  const formState = ref<{
    appId?: string;
    batchNo?: string;
    count: number;
    storeNo?: string;
  }>({
    appId: undefined,
    batchNo: undefined,
    count: 10,
    storeNo: undefined,
  });

  // 是否带商户上下文(全局台账进入不展示归属区)
  const hasMchContext = computed(() => !!context.value.mchNo);
  // 是否生成即绑定当前商户
  const bindMerchant = computed(() => hasMchContext.value && ownerMode.value === 'bind');
  // 商户展示名(名称未查回时回落商户号)
  const mchDisplayName = computed(() => mchName.value || context.value.mchNo || '');

  const formRules = computed(() => ({
    batchNo: [{ required: true, message: $t('payment.device.virtual.generate.validationBatchNo') }],
    count: [{ required: true, message: $t('payment.device.virtual.generate.validationCount') }],
  }));

  /**
   * 一键生成批次号: B + YYMMDDHHmmss
   */
  function genBatchNo() {
    formState.value.batchNo = `B${dayjs().format('YYMMDDHHmmss')}`;
  }

  /**
   * 加载商户名(仅展示用; 查询失败静默回落商户号)
   */
  async function loadMchName(mchNo: string) {
    mchName.value = '';
    try {
      const { data } = await MerchantApi.findByMchNo(mchNo);
      // 加载期间上下文已切换时不回填(防异步竞态串显)
      if (context.value.mchNo === mchNo) {
        mchName.value = data?.mchName || '';
      }
    } catch {
      // 静默降级: 展示回落商户号, 不影响生成
    }
  }

  /**
   * 加载商户可用应用下拉(可空=全部应用)
   */
  async function loadAppOptions(mchNo: string) {
    appOptions.value = [];
    const { data } = await MchAppInfoApi.enableList(mchNo);
    appOptions.value = (data || []).map((item) => ({
      label: item.appName ? `${item.appName} (${item.appId})` : (item.appId as string),
      value: item.appId as string,
      name: item.appName || (item.appId as string),
      no: item.appId as string,
    }));
  }

  /**
   * 加载商户门店下拉(可空=商户通用设备)
   */
  async function loadStoreOptions(mchNo: string) {
    storeOptions.value = [];
    const { data } = await MchStoreInfoApi.page({ mchNo, current: 1, size: 200 });
    storeOptions.value = (data?.records || []).map((item: any) => ({
      label: item.storeName ? `${item.storeName} (${item.storeNo})` : (item.storeNo as string),
      value: item.storeNo as string,
      name: item.storeName || (item.storeNo as string),
      no: item.storeNo as string,
    }));
  }

  /**
   * 打开抽屉: 重置表单并预填批次号; 带商户上下文时级联加载商户名/应用/门店
   *
   * @param ctx 生成上下文(列表页按当前筛选带入: 商户号/门店号)
   */
  async function show(ctx?: GenerateContext) {
    context.value = { ...ctx };
    // 带商户上下文默认生成即绑定当前商户; 全局台账进入固定入平台库存
    ownerMode.value = ctx?.mchNo ? 'bind' : 'stock';
    mchName.value = '';
    appOptions.value = [];
    storeOptions.value = [];
    formState.value = { appId: undefined, batchNo: undefined, count: 10, storeNo: undefined };
    visible.value = true;
    await nextTick();
    formRef.value?.clearValidate?.();
    genBatchNo();
    const mchNo = ctx?.mchNo;
    if (!mchNo) {
      return;
    }
    await Promise.all([loadMchName(mchNo), loadAppOptions(mchNo), loadStoreOptions(mchNo)]);
    // 门店工作台进入时预置该门店(门店下拉分页未含该店也保留, 后端生成阶段做归属校验)
    if (context.value.mchNo === mchNo) {
      formState.value.storeNo = ctx?.storeNo;
    }
  }

  /**
   * 关闭抽屉
   */
  function handleCancel() {
    visible.value = false;
  }

  /**
   * 生成并入库: 先表单校验与二次确认(归属按当前选择), 再原子生成(产号+入库一个事务)
   */
  async function handleGenerate() {
    try {
      await formRef.value?.validate();
    } catch {
      return;
    }
    const count = Number(formState.value.count);
    if (!Number.isInteger(count) || count < 1 || count > MAX_COUNT) {
      message.warning($t('payment.device.virtual.generate.countRangeWarning', { max: MAX_COUNT }));
      return;
    }
    const batchNo = formState.value.batchNo!.trim();
    // 生成确认(归属须显式确认: 绑定当前商户 / 入平台库存)
    const content = bindMerchant.value
      ? $t('payment.device.virtual.generate.confirmContentBind', {
          batchNo,
          count,
          mchName: mchDisplayName.value,
        })
      : $t('payment.device.virtual.generate.confirmContent', { batchNo, count });
    const pass = await new Promise<boolean>((resolve) => {
      confirm({
        title: $t('payment.device.virtual.generate.confirmTitle'),
        content,
        onOk: () => resolve(true),
        onCancel: () => resolve(false),
      });
    });
    if (!pass) {
      return;
    }
    submitting.value = true;
    try {
      const param: VirtualDeviceGenerateParam = { batchNo, count };
      if (bindMerchant.value) {
        param.mchNo = context.value.mchNo;
        param.appId = formState.value.appId;
        param.storeNo = formState.value.storeNo;
      }
      const { data: nos } = await VirtualDeviceApi.generate(param);
      const deviceNos: string[] = nos || [];
      if (deviceNos.length === 0) {
        message.warning($t('payment.device.virtual.generate.emptyResult'));
        return;
      }
      if (bindMerchant.value) {
        message.success(
          $t('payment.device.virtual.generate.successBind', {
            batchNo,
            count: deviceNos.length,
            mchName: mchDisplayName.value,
          }),
        );
      } else {
        message.success($t('payment.device.virtual.generate.success', { batchNo, count: deviceNos.length }));
      }
      // 生成即入库, 关闭抽屉并通知列表按本批批次号筛选刷新(带回归属供列表同步筛选口径)
      visible.value = false;
      emit('ok', {
        batchNo,
        mchNo: bindMerchant.value ? context.value.mchNo : undefined,
        appId: bindMerchant.value ? formState.value.appId : undefined,
        storeNo: bindMerchant.value ? formState.value.storeNo : undefined,
      });
    } finally {
      submitting.value = false;
    }
  }

  defineExpose({ show });
</script>

<template>
  <a-drawer
    v-model:open="visible"
    :title="$t('payment.device.virtual.generate.title')"
    :default-size="640"
    resizable
    destroy-on-hidden
  >
    <!-- 生成抽屉: 填数量一键产出, 成功后关闭并由列表按本批批次号筛选展示; 带商户上下文时默认生成即归属 -->
    <a-spin :spinning="submitting">
      <a-form ref="formRef" :model="formState" :rules="formRules" layout="vertical">
        <!-- 生成数量 -->
        <a-form-item :label="$t('payment.device.virtual.generate.count')" name="count">
          <div class="flex items-center gap-2">
            <a-input-number v-model:value="formState.count" :min="1" :max="5000" :precision="0" style="width: 160px" />
            <!-- 1 ~ 5000 台 -->
            <span class="text-xs text-muted-foreground">
              {{ $t('payment.device.virtual.generate.countRange', { max: 5000 }) }}
            </span>
          </div>
        </a-form-item>
        <!-- 归属: 仅带商户上下文时展示, 默认绑定当前商户(生成即归属), 可切换入平台库存 -->
        <a-form-item v-if="hasMchContext" :label="$t('payment.device.virtual.owner')">
          <a-radio-group v-model:value="ownerMode" button-style="solid">
            <a-radio-button value="bind">{{ $t('payment.device.virtual.generate.ownerBind') }}</a-radio-button>
            <a-radio-button value="stock">{{ $t('payment.device.virtual.generate.ownerStock') }}</a-radio-button>
          </a-radio-group>
          <div class="mt-2 text-xs text-muted-foreground">
            <template v-if="bindMerchant">
              {{ $t('payment.device.virtual.generate.ownerBindHint', { mchName: mchDisplayName }) }}
            </template>
            <template v-else>
              {{ $t('payment.device.virtual.generate.ownerStockHint') }}
            </template>
          </div>
        </a-form-item>
        <!-- 应用(仅绑定当前商户时可选, 空=全部应用) -->
        <a-form-item v-if="bindMerchant" :label="$t('payment.device.virtual.field.app')" name="appId">
          <EntitySelect
            v-model:value="formState.appId"
            :options="appOptions"
            :placeholder="$t('payment.device.virtual.bind.appPlaceholder')"
            allow-clear
          />
        </a-form-item>
        <!-- 门店(仅绑定当前商户时可选, 空=商户通用设备) -->
        <a-form-item v-if="bindMerchant" :label="$t('payment.device.virtual.field.store')" name="storeNo">
          <EntitySelect
            v-model:value="formState.storeNo"
            :options="storeOptions"
            :placeholder="$t('payment.device.virtual.bind.storePlaceholder')"
            allow-clear
          />
        </a-form-item>
        <!-- 批次号(自动生成, 可改) -->
        <a-form-item :label="$t('payment.device.virtual.field.batchNo')" name="batchNo">
          <a-space-compact block style="width: 100%">
            <a-input
              v-model:value="formState.batchNo"
              :placeholder="$t('payment.device.virtual.generate.batchNoPlaceholder')"
              :maxlength="64"
              style="flex: 1; min-width: 0"
            />
            <a-button type="primary" @click="genBatchNo">
              {{ $t('payment.device.virtual.generate.regen') }}
            </a-button>
          </a-space-compact>
        </a-form-item>
      </a-form>
      <!-- 号段规则说明(间距类放 wrapper, antd 组件上的间距类会被 cssinjs 覆盖失效) -->
      <div class="mt-4 text-xs leading-6 text-muted-foreground">
        <div>{{ $t('payment.device.virtual.generate.rule1') }}</div>
        <div>{{ $t('payment.device.virtual.generate.rule2') }}</div>
        <div v-if="bindMerchant">{{ $t('payment.device.virtual.generate.rule3Bind') }}</div>
        <div v-else>{{ $t('payment.device.virtual.generate.rule3') }}</div>
      </div>
    </a-spin>
    <template #footer>
      <a-space :size="8">
        <a-button @click="handleCancel">{{ $t('common.cancel') }}</a-button>
        <a-button type="primary" :loading="submitting" @click="handleGenerate">
          {{ $t('payment.device.virtual.generate.submit') }}
        </a-button>
      </a-space>
    </template>
  </a-drawer>
</template>
