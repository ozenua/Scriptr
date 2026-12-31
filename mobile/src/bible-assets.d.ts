// Offline Bibles in assets/bible are Metro assets: require() gives an asset id, not the data.
declare module "*.bible" {
  const asset: number;
  export default asset;
}
