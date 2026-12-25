import { supabase } from "../lib/supabase";

interface SignUpData {
    firstName: string;
    lastName: string;
    username: string;
    email: string;
    password: string;
    confirm: string;
    age: string;
    school: string;
    occupation: string;
    other: string;
}

export async function signUpUser(userData: SignUpData) {
  
  if (!supabase){
    return null
  }
  
  const { data, error } = await supabase.auth.signUp({
    email: userData.email,
    password: userData.password,
    options: {
      data: {
        first_name: userData.firstName,
        last_name: userData.lastName,
        username: userData.username,
        age: userData.age,
        university: userData.school,
        occupation: userData.occupation,
        occupation_other: userData.other,
      },
    },
  });

  if (error) {
    throw new Error(error.message);
    return null;
  }
  
  const {user, session} = data;


  if(!user && !session) {
    throw new Error("User and session are null");
    return null;
  }
  
  return data;
}


export async function signInUser(email: string, password: string) {

  if (!supabase) throw new Error("Supabase isn't set up.");

  const { data, error } = await supabase.auth.signInWithPassword({
  email: email.trim(),
  password: password,
  });

  // Throw Supabase's own error. LoginPage's catch turns it into a message.
  if (error) throw error;

  if(!data.user && !data.session) {
    return null;
  }

  return data;

}