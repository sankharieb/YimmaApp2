import {documentDirectory,getInfoAsync,makeDirectoryAsync,readAsStringAsync,writeAsStringAsync} from 'expo-file-system/legacy';
import {createCareEpisodeStore} from '../lib/care-episodes/careEpisodeLoop';
// Additive production storage: full content/media versions belong in persistent
// documents, not Android's small SQLite rows. Existing v6/learner keys untouched.
const directory=documentDirectory+'illustrated-production-v1/';
const storage={
 async getItem(key:string){const path=directory+encodeURIComponent(key)+'.json';return (await getInfoAsync(path)).exists?readAsStringAsync(path):null;},
 async setItem(key:string,value:string){await makeDirectoryAsync(directory,{intermediates:true});await writeAsStringAsync(directory+encodeURIComponent(key)+'.json',value);}
};
export const syntheticIllustratedEpisodes=createCareEpisodeStore(storage,'synthetic',undefined,'yimma.illustratedProduction.synthetic.v1');
export const localIllustratedEpisodes=createCareEpisodeStore(storage,'local',undefined,'yimma.illustratedProduction.local.v1');
