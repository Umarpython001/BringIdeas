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

  console.log("")
  console.log("")
  console.log("")

  const {user, session} = data;


  if(!user && !session) {
    throw new Error("User and session are null");
    return null;
  }
  
  console.log("THIS IS WHAT THE SIGNUP FUNCTION RETURNS AS DATA 🤔🤔🤔:", data);

  return data;
}