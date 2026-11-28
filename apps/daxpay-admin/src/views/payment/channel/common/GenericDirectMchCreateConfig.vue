<script lang="ts" setup>
  import type { PayProductResult } from '#/api/payment/masterdata/product.api';

  import { computed, nextTick, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import { createDirectChannelApi } from '#/api/payment/channel/common/direct-channel.api';
  import { PayProductApi } from '#/api/payment/masterdata/product.api';
  import ChannelLogo from '#/components/channel/ChannelLogo.vue';
  import { productI18nMap, productNameMap } from '#/enums/payment';
  import { useMessage } from '#/hooks/useMessage';
  import { readFileAsText } from '#/utils/file';

  import { type DirectChannelField, getDirectChannelSchema } from './directChannelSchema';

  defineOptions({ name: 'GenericDirectMchCreateConfig' });

  const emit = defineEmits<{
    (e: 'close'): void;
    (e: 'prev'): void;
  }>();

  const { message } = useMessage();

  const mchNo = ref('');
  const productCode = ref('');
  const channelCode = ref('');
  const visible = ref(false);
  // 当前步骤: identity=录入通道身份(建档) / key=配置密钥
  const step = ref<'identity' | 'key'>('identity');
  // 是否已完成(密钥保存成功)
  const done = ref(false);
  const loading = ref(false);
  // 新建的通道商户号(建档接口回传)
  const channelMchNo = ref('');
  // 生效环境: 由产品配置的 activeEnv 决定, 与后端建档时写入的 sandbox 一致
  const sandbox = ref(false);
  const productDetail = ref<PayProductResult>({});

  const identityFormRef = ref();
  const identityForm = ref<Record<string, any>>({});
  const keyFormRef = ref();
  const keyForm = ref<Record<string, any>>({});
  // 密钥配置回读快照: 用于"仅提交变更字段", 避免把回显的脱敏值/原值重复写回
  const rawKey = ref<Record<string, any>>({});

  /// 当前产品的建档 schema(未覆盖的通道为空)
  const schema = computed(() => getDirectChannelSchema(productCode.value));

  /// 密钥配置的沙箱参数: 单环境密钥表的通道不携带 sandbox(避免后端按不存在的列定位)
  function sandboxParam(): Record<string, any> {
    return schema.value?.sandboxScoped === false ? {} : { sandbox: sandbox.value };
  }

  /// 产品展示名称
  const productDisplayName = computed(() => {
    const product = productCode.value;
    if (!product) return '-';
    const i18nKey = productI18nMap[product];
    if (i18nKey) {
      return $t(i18nKey);
    }
    return productNameMap[product] || product;
  });

  /// 身份字段必填规则
  const identityRules = computed(() => {
    const rules: Record<string, any[]> = {
      channelMerchantName: [
        { required: true, message: $t('payment.merchant.channelMerchant.channelMerchantNameRequired') },
      ],
    };
    for (const field of schema.value?.identityFields || []) {
      if (field.required) {
        rules[field.field] = [
          {
            required: true,
            message: $t('payment.constant.product.productConsole.fieldRequired', {
              field: $t(field.labelKey),
            }),
          },
        ];
      }
    }
    return rules;
  });

  /// 密钥字段必填规则: 仅首次配置(快照为空)时校验, 已配置过的字段留空表示不修改
  const keyRules = computed(() => {
    const rules: Record<string, any[]> = {};
    for (const field of schema.value?.keyFields || []) {
      if (field.required && !rawKey.value[field.field]) {
        rules[field.field] = [
          {
            required: true,
            message: $t('payment.constant.product.productConsole.fieldRequired', {
              field: $t(field.labelKey),
            }),
          },
        ];
      }
    }
    return rules;
  });

  /**
   * 初始化(由通道建档分发页调用)
   */
  function init(no: string, product: string, channel: string) {
    mchNo.value = no;
    productCode.value = product;
    channelCode.value = channel;
    visible.value = true;
    step.value = 'identity';
    done.value = false;
    channelMchNo.value = '';
    identityForm.value = { channelMerchantName: '' };
    keyForm.value = {};
    rawKey.value = {};
    loadProduct();
    nextTick(() => {
      identityFormRef.value?.resetFields();
    });
  }

  /**
   * 加载产品详情: 取生效环境(决定密钥记录定位)与展示信息
   */
  function loadProduct() {
    if (!productCode.value) return;
    PayProductApi.findByCode(productCode.value)
      .then(({ data }) => {
        productDetail.value = data || {};
        sandbox.value = data?.activeEnv === 'sandbox';
      })
      .catch(() => {
        productDetail.value = {};
        sandbox.value = false;
      });
  }

  /**
   * 第一步: 建通道商户(身份字段), 成功后进入密钥配置
   */
  function handleNext() {
    identityFormRef.value
      ?.validate()
      .then(async () => {
        if (!schema.value) return;
        loading.value = true;
        try {
          const api = createDirectChannelApi(schema.value.channel || channelCode.value, schema.value.apiUrls);
          const { data } = await api.create({
            mchNo: mchNo.value,
            product: productCode.value,
            ...identityForm.value,
          });
          channelMchNo.value = data || '';
          message.success($t('payment.merchant.channelMerchant.createSuccess'));
          // 回读密钥配置(建档时已建行, 此处仅身份字段有值), 用于回填与变更比对
          // 回读失败不阻塞流程: 建档已完成, 按空快照继续录入密钥
          try {
            const { data: keyData } = await api.findKeyConfig({
              channelMchNo: channelMchNo.value,
              ...sandboxParam(),
            });
            rawKey.value = { ...keyData };
            keyForm.value = pickKeyFields(keyData || {});
          } catch {
            rawKey.value = {};
            keyForm.value = pickKeyFields({});
          }
          step.value = 'key';
        } finally {
          loading.value = false;
        }
      })
      .catch(() => {});
  }

  /**
   * 第二步: 保存密钥(仅提交发生变化的字段, 未修改的敏感字段不上送)
   */
  function handleSaveKey() {
    keyFormRef.value
      ?.validate()
      .then(async () => {
        if (!schema.value) return;
        loading.value = true;
        try {
          const api = createDirectChannelApi(schema.value.channel || channelCode.value, schema.value.apiUrls);
          const payload: Record<string, any> = {
            channelMchNo: channelMchNo.value,
            ...sandboxParam(),
          };
          let changed = 0;
          for (const field of schema.value.keyFields) {
            const value = keyForm.value[field.field];
            if (value === undefined || value === null || String(value).trim() === '') {
              continue;
            }
            if (value !== rawKey.value[field.field]) {
              payload[field.field] = value;
              changed += 1;
            }
          }
          if (changed === 0) {
            // 无变更时不发请求, 直接视为完成
            message.warning($t('payment.constant.product.productConsole.noKeyChange'));
            done.value = true;
            return;
          }
          await api.saveKeyConfig(payload);
          message.success($t('common.saveSuccess'));
          done.value = true;
        } finally {
          loading.value = false;
        }
      })
      .catch(() => {});
  }

  /**
   * 从密钥配置回读结果中挑出 schema 声明的字段
   */
  function pickKeyFields(data: Record<string, any>): Record<string, any> {
    const result: Record<string, any> = {};
    for (const field of schema.value?.keyFields || []) {
      result[field.field] = data?.[field.field] ?? '';
    }
    return result;
  }

  /**
   * 证书/密钥文件读取为文本填入表单(文件不上传, 仅取内容后随表单提交)
   */
  function handleUpload(info: any, field: DirectChannelField) {
    const file = info?.file;
    if (!file) return;
    readFileAsText(file).then((content) => {
      keyForm.value[field.field] = content;
      message.success($t('components.upload.uploadSuccess', { name: file.name }));
    });
  }

  /** 上一步(仅身份步骤可返回) */
  function handlePrev() {
    emit('prev');
  }

  /** 稍后配置密钥: 建档已完成但密钥未配置, 提示该通道暂不可发起支付 */
  function handleLater() {
    message.warning($t('payment.constant.product.productConsole.keyNotConfigured'));
    emit('close');
  }

  defineExpose({ init });
</script>

<template>
  <div v-if="visible">
    <!-- 未登记 schema 的通道: 兜底提示(正常不会出现) -->
    <div v-if="!schema" class="flex flex-col items-center justify-center py-12">
      <a-empty :description="$t('payment.merchant.channelMerchant.createNotSupportYet')" />
      <a-button class="mt-4" @click="handlePrev">
        {{ $t('payment.merchant.channelMerchant.prevStep') }}
      </a-button>
    </div>

    <!-- 完成 -->
    <div v-else-if="done" class="flex flex-col items-center justify-center py-12">
      <div class="w-20 h-20 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center mb-6">
        <IconifyIcon icon="ant-design:check-circle-filled" class="text-4xl text-green-500" />
      </div>
      <div class="text-xl font-bold text-foreground mb-2">
        {{ $t('payment.merchant.channelMerchant.createSuccess') }}
      </div>
      <div class="text-sm text-muted-foreground mb-8">
        {{ $t('payment.constant.product.productConsole.createDoneDesc') }}
      </div>
      <a-button type="primary" @click="emit('close')">
        {{ $t('payment.merchant.channelMerchant.closePage') }}
      </a-button>
    </div>

    <!-- 第一步: 通道身份 -->
    <a-spin v-else-if="step === 'identity'" :spinning="loading">
      <a-form
        ref="identityFormRef"
        :model="identityForm"
        :rules="identityRules"
        :label-col="{ span: 6 }"
        :wrapper-col="{ span: 16 }"
        :validate-trigger="['blur', 'change']"
      >
        <!-- 国际化: 支付产品 -->
        <a-form-item :label="$t('payment.merchant.channelMerchant.product')">
          <div class="flex items-center gap-2 h-8">
            <ChannelLogo v-if="channelCode" :product="productCode" :channel="channelCode" :size="24" />
            <span class="text-foreground">{{ productDisplayName }}</span>
            <a-tag v-if="productDetail.activeEnv === 'sandbox'" color="orange">
              {{ $t('payment.constant.product.productConfig.sandboxLabel') }}
            </a-tag>
          </div>
        </a-form-item>
        <!-- 国际化: 通道商户名称 -->
        <a-form-item :label="$t('payment.merchant.channelMerchant.channelMerchantName')" name="channelMerchantName">
          <a-input
            v-model:value="identityForm.channelMerchantName"
            :placeholder="$t('payment.merchant.channelMerchant.pleaseInputName')"
          />
        </a-form-item>
        <!-- 通道身份字段: 建档时录入, 创建后不可修改 -->
        <a-form-item
          v-for="field in schema.identityFields"
          :key="field.field"
          :label="$t(field.labelKey)"
          :name="field.field"
        >
          <a-input
            v-model:value="identityForm[field.field]"
            :placeholder="$t('payment.constant.product.productConsole.inputPlaceholder', { field: $t(field.labelKey) })"
          />
        </a-form-item>
        <div class="flex justify-center gap-4 mt-8 pt-6 border-t border-border">
          <a-button @click="handlePrev">
            {{ $t('payment.merchant.channelMerchant.prevStep') }}
          </a-button>
          <a-button type="primary" :loading="loading" @click="handleNext">
            {{ $t('payment.merchant.channelMerchant.nextStep') }}
          </a-button>
        </div>
      </a-form>
    </a-spin>

    <!-- 第二步: 密钥配置 -->
    <a-spin v-else :spinning="loading">
      <a-alert
        type="info"
        show-icon
        class="mb-4"
        :message="$t('payment.constant.product.productConsole.keyStepTitle')"
        :description="$t('payment.constant.product.productConsole.keyStepTip')"
      />
      <a-form
        ref="keyFormRef"
        :model="keyForm"
        :rules="keyRules"
        :label-col="{ span: 6 }"
        :wrapper-col="{ span: 16 }"
        :validate-trigger="['blur', 'change']"
      >
        <a-form-item
          v-for="field in schema.keyFields"
          :key="field.field"
          :label="$t(field.labelKey)"
          :name="field.field"
        >
          <!-- 密码类字段 -->
          <a-input-password
            v-if="field.type === 'password'"
            v-model:value="keyForm[field.field]"
            :placeholder="$t('payment.constant.product.productConsole.inputPlaceholder', { field: $t(field.labelKey) })"
          />
          <!-- 文本域/证书内容(支持粘贴) -->
          <a-textarea
            v-else-if="field.type === 'textarea' || field.type === 'upload'"
            v-model:value="keyForm[field.field]"
            :auto-size="{ minRows: 3, maxRows: 8 }"
            :placeholder="$t('payment.constant.product.productConsole.uploadOrPaste')"
          />
          <!-- 普通文本 -->
          <a-input
            v-else
            v-model:value="keyForm[field.field]"
            :placeholder="$t('payment.constant.product.productConsole.inputPlaceholder', { field: $t(field.labelKey) })"
          />
          <!-- 证书/密钥文件读取为文本 -->
          <div v-if="field.type === 'upload'" class="mt-2">
            <a-upload
              :multiple="false"
              :show-upload-list="false"
              accept=".pem,.cer,.crt,.pfx,.key,.txt"
              :before-upload="() => false"
              @change="(info: any) => handleUpload(info, field)"
            >
              <a-button size="small">
                <template #icon>
                  <IconifyIcon icon="ant-design:upload-outlined" />
                </template>
                {{ $t('payment.constant.product.productConsole.uploadFile') }}
              </a-button>
            </a-upload>
          </div>
        </a-form-item>
        <div class="flex justify-center gap-4 mt-8 pt-6 border-t border-border">
          <a-button @click="handleLater">
            {{ $t('payment.constant.product.productConsole.configLater') }}
          </a-button>
          <a-button type="primary" :loading="loading" @click="handleSaveKey">
            {{ $t('payment.constant.product.productConsole.saveKey') }}
          </a-button>
        </div>
      </a-form>
    </a-spin>
  </div>
</template>
