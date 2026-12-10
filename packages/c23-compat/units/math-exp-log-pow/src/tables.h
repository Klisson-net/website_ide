/* Tables and constants of unit "math-exp-log-pow", each as a long double pair
 * (binary128 on this target): hi is the value rounded to nearest, lo the rest,
 * rounded to nearest. kernel.h derives the double pairs from them, so that
 * there is one copy of the digits.
 *
 * Computed with GNU MPFR 4.2 at 2000 bits, rounded with mpfr_set and
 * MPFR_RNDN to 113 bits:
 *
 *   EXP2_64     2^(i/64) for i = 0 to 63      mpfr_exp2 of i/64
 *   EXP2_4096   2^(j/4096) for j = 0 to 63    mpfr_exp2 of j/4096
 *   LN2         ln 2                          mpfr_const_log2
 *   LOG2E       1/ln 2 = log2(e)
 *   LN10        ln 10                         mpfr_log of 10
 *   LOG10E      1/ln 10 = log10(e)
 *   LOG2_10     log2(10)                      mpfr_log2 of 10
 *   LOG10_2     log10(2)                      mpfr_log10 of 2
 *
 * pnpm accuracy checks every entry: accuracy.c computes 2^x - 1 at each
 * x = i/64 and x = j/4096 for each type.
 * SPDX-License-Identifier: MIT-0 */

#define __KLISSON_EXP2_64(X)                                                                       \
  X(0x1p+0L, 0x0p+0L)                                                                              \
  X(0x1.02c9a3e778060ee6f7caca4f7a2ap+0L, -0x1.085b0a3d74d50e8d1d917bfc529fp-114L)                 \
  X(0x1.059b0d31585743ae7c548eb68ca4p+0L, 0x1.7fe53e3495f7df4baf84a05e2a0dp-116L)                  \
  X(0x1.0874518759bc808c35f25d9427fap+0L, 0x1.5820d96b414ec4c9d06806bddad1p-115L)                  \
  X(0x1.0b5586cf9890f6298b92b71842aap+0L, -0x1.f26f5bafdd30c53d757515ea64ebp-114L)                 \
  X(0x1.0e3ec32d3d1a2020742e4f8af6a5p+0L, 0x1.4ab12cd62c44a7a7e59a914d39a9p-114L)                  \
  X(0x1.11301d0125b50a4ebbf1aed9318dp+0L, -0x1.53a33b854e9911a8bd8e8794f00ap-116L)                 \
  X(0x1.1429aaea92ddfb34101943b2586dp+0L, 0x1.844b389bea7aedd221d3865a45d2p-120L)                  \
  X(0x1.172b83c7d517adcdf7c8c50eb14ap+0L, 0x1.e480d5427fdf5d61a4fc8f09af74p-114L)                  \
  X(0x1.1a35beb6fcb753cb698f692d1c83p+0L, 0x1.69b0c1c93573eb8c6e139250b319p-114L)                  \
  X(0x1.1d4873168b9aa7805b8028990f08p+0L, -0x1.59d2f77e46e7a64c3eb8a3798e48p-114L)                 \
  X(0x1.2063b88628cd63b8eeb02950929dp+0L, 0x1.f890fa43857080084c9bce637f9p-117L)                   \
  X(0x1.2387a6e75623866c1fadb1c15cb6p+0L, -0x1.b13f35ea65bf482586c876fe1a85p-114L)                 \
  X(0x1.26b4565e27cdd257a673281d3b25p+0L, -0x1.88c6c5b9e488a802ec653e0aa4bdp-114L)                 \
  X(0x1.29e9df51fdee12c25d15f5a24aa4p+0L, -0x1.0d5dbd4fdcb7f0049fd7e5024e5ap-114L)                 \
  X(0x1.2d285a6e4030b40091d536d07538p+0L, 0x1.162707346cf900629ac4d1158a93p-114L)                  \
  X(0x1.306fe0a31b7152de8d5a46305c86p+0L, -0x1.21343d8cbc9d60afd0e50e934682p-116L)                 \
  X(0x1.33c08b26416ff4c9c8610d96696cp+0L, -0x1.a8ba9b3f1ab189aca6754f8d72d1p-118L)                 \
  X(0x1.371a7373aa9caa7145502f454798p+0L, 0x1.f8f84945afe71a66f90cbb4ecd85p-114L)                  \
  X(0x1.3a7db34e59ff6ea1bc9299e0a1d3p+0L, 0x1.b0b1ff17c29677589a033a6fe2d5p-115L)                  \
  X(0x1.3dea64c12342235b41223e13d774p+0L, -0x1.174d1f51f6ef660eaeef034400c2p-118L)                 \
  X(0x1.4160a21f72e29f84325b8f3db62p+0L, -0x1.32b43eafc6517ea72efb0660421cp-114L)                  \
  X(0x1.44e086061892d03136f409df01ap+0L, -0x1.0ac312de3d921e9b8a8d2c2c336fp-114L)                  \
  X(0x1.486a2b5c13cd013c1a3b69062f04p+0L, -0x1.e114518bc54043f8c89b38dbe7a7p-115L)                 \
  X(0x1.4bfdad5362a271d4397afec42e21p+0L, -0x1.fc9c45d1ea63a8607d1b4ec6cebp-116L)                  \
  X(0x1.4f9b2769d2ca6ad33d8b69aa073fp+0L, -0x1.aa1fd7b685cd658ccc2459ed8cbcp-116L)                 \
  X(0x1.5342b569d4f81df0a83c49d86a64p+0L, -0x1.6331ab837acff49f6d7368d8777fp-117L)                 \
  X(0x1.56f4736b527da66ecb004764eb3cp+0L, 0x1.e5eb567b003af98e4e59cd5f5acep-121L)                  \
  X(0x1.5ab07dd48542958c93015191eb34p+0L, 0x1.76235f204a0381a7ef6d8b2f8a0cp-114L)                  \
  X(0x1.5e76f15ad21486e9be4c20399767p+0L, -0x1.7e6add7e9f585eb109352b9c620bp-114L)                 \
  X(0x1.6247eb03a5584b1f0fa06fd2da43p+0L, -0x1.138c541823376291d44341893b79p-114L)                 \
  X(0x1.66238825522249127d9e29b8f315p+0L, -0x1.73202c8fd71483a1e0022f0d5985p-114L)                 \
  X(0x1.6a09e667f3bcc908b2fb1366ea95p+0L, 0x1.f4f8eb7b05d449dd426768bd642cp-114L)                  \
  X(0x1.6dfb23c651a2ef220e2cbe1bbaa8p+0L, 0x1.a59f88abbe777df360e20850e775p-115L)                  \
  X(0x1.71f75e8ec5f73dd2370f2ef0acd7p+0L, -0x1.a5e5a54e930baefa912cdd2876c1p-115L)                 \
  X(0x1.75feb564267c8bf6e9aa33a48b27p+0L, 0x1.c601798685ee5528b6b61b9d3ae1p-118L)                  \
  X(0x1.7a11473eb0186d7d51023f6cda1fp+0L, 0x1.7bd0ad9a5de5814c7a086cd25f01p-114L)                  \
  X(0x1.7e2f336cf4e62105d02ba15797e1p+0L, 0x1.c28509fe3f37d7ce41841f54abadp-114L)                  \
  X(0x1.82589994cce128acf88afab34a01p+0L, 0x1.ed5acb977581ea65a737bfbfb9cbp-117L)                  \
  X(0x1.868d99b4492ec80e41d90ac2517p+0L, 0x1.d2135cfc4dbed5de595adb8c6b0bp-114L)                   \
  X(0x1.8ace5422aa0db5ba7c55a192c9bbp+0L, 0x1.f376b0f939998251a36c7686006ep-115L)                  \
  X(0x1.8f1ae991577362b982745c72ed8p+0L, 0x1.3bf26d2b85162ba5182675329126p-114L)                   \
  X(0x1.93737b0cdc5e4f4501c3f2540a23p+0L, -0x1.681da853f24e0be6c880b22fdcp-115L)                   \
  X(0x1.97d829fde4e4f8b9e920f91e8bd8p+0L, -0x1.24628ebb49097e7f7b338cab20d8p-116L)                 \
  X(0x1.9c49182a3f0901c7c46b071f2be6p+0L, -0x1.c89486bcf7a39e4dbd2ea21633a8p-114L)                 \
  X(0x1.a0c667b5de564b29ada8b8cab34ap+0L, -0x1.57ef755c960aebb4494eae66cb2ap-114L)                 \
  X(0x1.a5503b23e255c8b424491caf87bdp+0L, -0x1.febd6feb1fa3f0420d402c4ce7e6p-114L)                 \
  X(0x1.a9e6b5579fdbf43eb243bdff4c4cp+0L, 0x1.62d5c73d1972bc1ed2e7d314004ap-114L)                  \
  X(0x1.ae89f995ad3ad5e8734d1773205ap+0L, 0x1.fef0eb99d7a9102c58b5ae09d6dp-114L)                   \
  X(0x1.b33a2b84f15faf6bfd0e7bd947c2p+0L, 0x1.5d5e076ed26c48df21edb867dd8ep-114L)                  \
  X(0x1.b7f76f2fb5e46eaa7b081ab53c53p+0L, 0x1.532240f0d5b92d896ab309d868eep-114L)                  \
  X(0x1.bcc1e904bc1d2247ba0f45b3d08dp+0L, -0x1.7a6febc7b6a15320da933db6f37ap-115L)                 \
  X(0x1.c199bdd85529c2220cb12a091ba6p+0L, 0x1.9e51125928d998490010e5cce9f9p-114L)                  \
  X(0x1.c67f12e57d14b4a2137fd20f2b3p+0L, 0x1.dd9e6b151a6d1f9d5d5f51f9765dp-116L)                   \
  X(0x1.cb720dcef90691503cbd1e949db7p+0L, 0x1.8765566b032db74fb56677e6adb1p-114L)                  \
  X(0x1.d072d4a07897b8d0f22f21a158e2p+0L, -0x1.c1100e7683d82ccd6fde2f1cdc66p-114L)                 \
  X(0x1.d5818dcfba48725da05aeb66e0ddp+0L, -0x1.5829d82a98fde240371f413970bap-114L)                 \
  X(0x1.da9e603db3285708c01a5b6d4c98p+0L, -0x1.3b721e273d626d46cd8dc60da93ep-117L)                 \
  X(0x1.dfc97337b9b5eb968cac39ed291bp+0L, 0x1.c896a513bf56ed5492e49c943842p-114L)                  \
  X(0x1.e502ee78b3ff6273d130153991e9p+0L, -0x1.6d34c3d2d883d0a3c5a0ef13c569p-117L)                 \
  X(0x1.ea4afa2a490d9858f73a18f5db3p+0L, 0x1.f86dea20610ceee13eb7bb006527p-116L)                   \
  X(0x1.efa1bee615a27771fd21a92dac1fp+0L, 0x1.b75748a7fda391bc9f8f7b3cbdadp-114L)                  \
  X(0x1.f50765b6e4540674f84b762862bbp+0L, -0x1.9bffc80ef2b517591dbdda6b205bp-122L)                 \
  X(0x1.fa7c1819e90d82e90a7e74b263c2p+0L, -0x1.1fcf9e4844d7a59f86e62dd7a499p-115L)

#define __KLISSON_EXP2_4096(X)                                                                     \
  X(0x1p+0L, 0x0p+0L)                                                                              \
  X(0x1.000b175effdc76ba38e31671ca94p+0L, -0x1.a3665ae73c742bd1733b5d261acfp-114L)                 \
  X(0x1.00162f3904051fa128bca9c55c32p+0L, -0x1.a1f9222ceeaa01f93bf12679000dp-116L)                 \
  X(0x1.0021478e11ce6504572dac5aa383p+0L, -0x1.2fc4ba5704fb7c751928c2b300bp-114L)                  \
  X(0x1.002c605e2e8cec506d21bfc89a24p+0L, -0x1.7fbdfe4fd6f4a894607db2384712p-114L)                 \
  X(0x1.003779a95f959611c47530d7a7ccp+0L, 0x1.3782deecae109fd939e4f337786ap-114L)                  \
  X(0x1.0042936faa3d7df6f7b75b791116p+0L, -0x1.4d6dfe3078b5573503b6d0ade665p-115L)                 \
  X(0x1.004dadb113d9fad3720977f681a7p+0L, 0x1.15b42536aea92814e71195ee70f4p-114L)                  \
  X(0x1.0058c86da1c09ea1ff19d294cf2fp+0L, 0x1.9e71a2fc17ad8fd71071e858c603p-114L)                  \
  X(0x1.0063e3a5594736875b3b6ee5203bp+0L, 0x1.6b58f6321e8e84c97d33cc84ae24p-115L)                  \
  X(0x1.006eff583fc3cad4c39a17ffafap+0L, -0x1.cbe9fde68b49b5363c2231d886dcp-114L)                  \
  X(0x1.007a1b865a8c9f0a868adee372d6p+0L, -0x1.5e59d74d4c4ba56c47fa7b26c693p-122L)                 \
  X(0x1.0085382faef831da93f90835f754p+0L, -0x1.e1d28908b3d7404364d3e4d75969p-114L)                 \
  X(0x1.00905554425d3d2b0def6a9ed88cp+0L, -0x1.bd0f5c5c2724b440275a09cb0f75p-114L)                 \
  X(0x1.009b72f41a12b618d93e3efa3dfap+0L, -0x1.979466b4f866c1ca9e6179f7f1fp-119L)                  \
  X(0x1.00a6910f3b6fccfa2e3d639dde3ap+0L, 0x1.f285629bb4d6d20a74a7407003abp-115L)                  \
  X(0x1.00b1afa5abcbed6129ab13ec11ddp+0L, -0x1.aaeea91f9e03cda2f85311c7f737p-114L)                 \
  X(0x1.00bcceb7707ebe1e5da715708e56p+0L, 0x1.0a1e207cced092e1337ca6881fa2p-114L)                  \
  X(0x1.00c7ee448ee0214362ca5bc26f16p+0L, -0x1.cbee349320ecdb81e6366c896548p-116L)                 \
  X(0x1.00d30e4d0c483425695b24674072p+0L, 0x1.959261a5680f340057ab9ee6c70cp-116L)                  \
  X(0x1.00de2ed0ee0f4f5fca9d8bf2cdd6p+0L, 0x1.87276754509f037248ad762ffd7ap-115L)                  \
  X(0x1.00e94fd0398e06d69a409d9f823fp+0L, -0x1.aaa87e9ffe44cb78ac36e60fb772p-114L)                 \
  X(0x1.00f4714af41d29b937e7de9b37c6p+0L, -0x1.70dc9200cde7b2ea7c6e1d1a99f7p-114L)                 \
  X(0x1.00ff93412315c284e0d1564460b1p+0L, -0x1.176b00cfcc130bebc4611ea9d8d9p-114L)                 \
  X(0x1.010ab5b2cbd1170741981493821dp+0L, 0x1.3357875c7f7d657996c3c44ceab4p-114L)                  \
  X(0x1.0115d89ff3a8a861081337ed061ep+0L, 0x1.3b3cd43afa20442c30cefd0694cfp-114L)                  \
  X(0x1.0120fc089ff633087551739778cbp+0L, 0x1.4554591389f00a5f21c23ed3e9bfp-114L)                  \
  X(0x1.012c1fecd613aecbefb118125174p+0L, 0x1.ca368a20ed04c4fcbb07fbf46d54p-114L)                  \
  X(0x1.0137444c9b5b4ed495149e8976ep+0L, 0x1.edb1095d925cea99bcb7e6de5b42p-114L)                   \
  X(0x1.01426927f52781a8cd33b8a1bb2dp+0L, 0x1.bb9c389094509cee43355ca22e4dp-114L)                  \
  X(0x1.014d8e7ee8d2f12edc08e5da999fp+0L, 0x1.16fe142bc986d72df78caefab208p-114L)                  \
  X(0x1.0158b4517bb882af745b8fc18e5dp+0L, -0x1.722cc4d026ea9d53a9ab2e60b64ap-114L)                 \
  X(0x1.0163da9fb33356d84a66ae336dcep+0L, -0x1.6fff04fecf27d076fefe1e5529a3p-118L)                 \
  X(0x1.016f0169949ec9bea69bf4e82f09p+0L, -0x1.55b97e9b5b51dbeb15bd39b34a7fp-115L)                 \
  X(0x1.017a28af255672e1f8838b85aa67p+0L, -0x1.3339adaf5415a4cc2b6527d24554p-115L)                 \
  X(0x1.018550706ab6252e69b85175db1ep+0L, 0x1.fef299e4f651d0ba4bed0dc58a59p-114L)                  \
  X(0x1.019078ad6a19eeff7100aebd406bp+0L, -0x1.b9f5c7de3b930726196bc858f3b9p-114L)                 \
  X(0x1.019ba16628de1a226583f30e0885p+0L, 0x1.8e2fcbdab2ab65a910eb6fc5254dp-116L)                  \
  X(0x1.01a6ca9aac5f2bd9121c4454bd73p+0L, -0x1.646f7340d38a04bb15e63b493691p-114L)                 \
  X(0x1.01b1f44af9f9e4dc48c51dfb3954p+0L, -0x1.5329d05a0c44884acf2f7f46510fp-114L)                 \
  X(0x1.01bd1e77170b415e7626621eb5abp+0L, -0x1.3d914a5db2048a531c546f6bd35bp-121L)                 \
  X(0x1.01c8491f08f0790e353bfdf5d6c3p+0L, -0x1.a9c6bbd9366fdb0dc0fdca4adad3p-115L)                 \
  X(0x1.01d37442d506ff18e31a22a3a213p+0L, 0x1.fcbc28c4deebd6258094df544788p-114L)                  \
  X(0x1.01de9fe280ac822d32ce13b45c4cp+0L, -0x1.f683cf7580e4a02a81c14f31d17bp-116L)                 \
  X(0x1.01e9cbfe113eec7dc15b8c815955p+0L, -0x1.4f57492d74a14df2d0d4eda049dp-115L)                  \
  X(0x1.01f4f8958c1c63c3a9d6bdb8d668p+0L, 0x1.283370761b5ce7d7e44f1eb5df8ap-115L)                  \
  X(0x1.020025a8f6a34941199ae447040ep+0L, 0x1.9e3118525e07f78529c97f6dffe4p-115L)                  \
  X(0x1.020b5338563239c3e49d7add7395p+0L, -0x1.eb6c7858824151b7d4bd67f45d16p-114L)                 \
  X(0x1.02168143b0280da819de0756294dp+0L, -0x1.ab05636003d35980021525a490cap-115L)                 \
  X(0x1.0221afcb09e3d8da97f2852fa2a3p+0L, 0x1.82209ee96b903910b0f45fe2b123p-115L)                  \
  X(0x1.022cdece68c4eadba1b06e5f2cdap+0L, -0x1.d4491e7e21f5ebeeaac56ccd5873p-116L)                 \
  X(0x1.02380e4dd22acec172f263b6f6f8p+0L, -0x1.d13eca3ad9efb05e3d6dea10ee2fp-115L)                 \
  X(0x1.02433e494b754b3ad57a761d5739p+0L, -0x1.f70b11dafee02d539af1d00c9c59p-116L)                 \
  X(0x1.024e6ec0da046291b5f111d2ca1p+0L, 0x1.519ada38ad7502e18a96ebf0e93ap-115L)                   \
  X(0x1.02599fb4833852adb9008d043e8cp+0L, 0x1.22d8b2f742bd9d4370a5718a10a2p-115L)                  \
  X(0x1.0264d1244c719516d08d5ae751b2p+0L, 0x1.3f88b1d45e7b5ffe718170d9bb91p-118L)                  \
  X(0x1.027003103b10def7d10ae49e2826p+0L, 0x1.2869cea3c3530355654f9c7f1fa9p-115L)                  \
  X(0x1.027b35785477212106ed0920a33cp+0L, -0x1.daa7eb27455d853e0aee1acec711p-117L)                 \
  X(0x1.0286685c9e05880acc364568bc4cp+0L, -0x1.0f42bea676f364a8cf13700e52adp-114L)                 \
  X(0x1.02919bbd1d1d7bd81e22861fdef2p+0L, -0x1.c88ffb66bff1084a7823aae52922p-114L)                 \
  X(0x1.029ccf99d720a05932eea40b289dp+0L, 0x1.6e212aad590a8dcb7be0d5b65257p-114L)                  \
  X(0x1.02a803f2d170d50e0fbc8c7481a3p+0L, 0x1.306e4a0f8febd028e06eefe87c7bp-118L)                  \
  X(0x1.02b338c8117035291e9416ce91bfp+0L, -0x1.a819dc97035d087a709ab9ea88b7p-117L)                 \
  X(0x1.02be6e199c811791c48088d19fcbp+0L, 0x1.5cfa6daf83ee318c903910e711bdp-114L)

#define __KLISSON_LN2(X)                                                                           \
  X(0x1.62e42fefa39ef35793c7673007e6p-1L, -0x1.2a17e1979b31ace93a4ebe5d148fp-117L)
#define __KLISSON_LOG2E(X)                                                                         \
  X(0x1.71547652b82fe1777d0ffda0d23ap+0L, 0x1.f4475abbd546eb4ad2c45928b367p-114L)
#define __KLISSON_LN10(X)                                                                          \
  X(0x1.26bb1bbb5551582dd4adac5705a6p+1L, 0x1.451c51fd9f3b4bbf21d078c3d04p-115L)
#define __KLISSON_LOG10E(X)                                                                        \
  X(0x1.bcb7b1526e50e32a6ab7555f5a68p-2L, -0x1.1e6e08e5cfedd1b2efee2e0695d8p-116L)
#define __KLISSON_LOG2_10(X)                                                                       \
  X(0x1.a934f0979a3715fc9257edfe9b6p+1L, -0x1.2599349d500e4262958b724a9bfcp-113L)
#define __KLISSON_LOG10_2(X)                                                                       \
  X(0x1.34413509f79fef311f12b35816f9p-2L, 0x1.17826ad30c543d1f3498a5e6f26bp-117L)
